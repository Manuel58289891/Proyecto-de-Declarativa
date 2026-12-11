{-# LANGUAGE DeriveAnyClass #-}
{-# LANGUAGE DeriveGeneric #-}
{-# LANGUAGE OverloadedStrings #-}

-- | Assignment Optimization Engine (secciones 6, 8 y 9 de la propuesta).
--
-- Branch & Bound sobre las asignaciones pedido → mensajero:
--
-- * Cada nivel del árbol decide qué hacer con un pedido: dárselo a uno de
--   los mensajeros compatibles o dejarlo sin asignar.
-- * Cada opción se evalúa con la ruta ÓPTIMA real del mensajero
--   ('bestRoute'), así asignación y rutas no son problemas aislados.
-- * Cota inferior = coste actual + coste mínimo posible de cada pedido que
--   falta decidir. Si la cota no mejora la mejor solución, se poda la rama.
--
-- La búsqueda es una función pura que produce una lista perezosa de
-- eventos. Gracias a la evaluación perezosa, quien la consume (el módulo
-- 'Traelo.Engine') puede detenerla cuando se agota el límite de tiempo y
-- quedarse con la mejor solución encontrada hasta ese momento.
module Traelo.Assignment
  ( Solution (..)
  , Event (..)
  , searchAssignments
  , solutionFromRoutes
  , betterThan
  ) where

import Control.DeepSeq (NFData)
import Data.List (sortOn)
import qualified Data.Map.Strict as M
import Data.Maybe (fromMaybe)
import Data.Ord (Down (..))
import qualified Data.Set as S
import Data.Text (Text)
import GHC.Generics (Generic)
import Traelo.Analysis
import Traelo.Problem
import Traelo.Route
import Traelo.Types

data Solution = Solution
  { solRoutes     :: !(M.Map CourierId Route)
  , solUnassigned :: ![OrderP]
  , solPrimary    :: !Double   -- ^ coste: entregas ponderadas + retrasos + no atendidos
  , solMakespan   :: !Minutes  -- ^ criterio secundario (equilibrio): fin de la última ruta
  }
  deriving (Show, Generic, NFData)

data Event
  = Explored !Int        -- ^ nodos explorados (asignación + rutas)
  | Improved !Solution   -- ^ nueva mejor solución

solutionFromRoutes :: Problem -> M.Map CourierId Route -> [OrderP] -> Solution
solutionFromRoutes p routes un =
  Solution
    { solRoutes = routes
    , solUnassigned = un
    , solPrimary =
        sum (map rCost (M.elems routes))
          + sum (map (unassignedCost (pConfig p)) un)
    , solMakespan = maximum (0 : [rFinish r | r <- M.elems routes, not (null (rVisits r))])
    }

-- | Orden lexicográfico: primero el coste; a igual coste, el mejor
-- equilibrio (la última ruta termina antes). El equilibrio es secundario:
-- nunca se empeora el coste para repartir mejor.
betterThan :: Solution -> Solution -> Bool
betterThan a b =
  solPrimary a < solPrimary b - eps
    || (abs (solPrimary a - solPrimary b) <= eps && solMakespan a < solMakespan b - eps)

------------------------------------------------------------------------

type Memo = M.Map (CourierId, S.Set OrderId) (Maybe Route)

data Node = Node
  { nRemaining  :: [OrderP]
  , nRoutes     :: M.Map CourierId Route
  , nUnassigned :: [OrderP]
  , nCost       :: !Double
  }

data SearchState = SearchState
  { ssBest :: !Solution
  , ssMemo :: !Memo  -- ^ rutas ya calculadas por (mensajero, conjunto de pedidos)
  }

-- | Prepara la búsqueda. Recibe soluciones factibles ya conocidas
-- (semillas) y devuelve la mejor solución inicial junto con el flujo
-- perezoso de eventos. La inicial es la mejor entre las semillas y la de no
-- asignar ningún pedido nuevo: así, aunque el tiempo se agote enseguida, el
-- resultado nunca es peor que ellas, y la poda es efectiva desde el primer nodo.
searchAssignments :: Problem -> [Solution] -> Either Text (Solution, [Event])
searchAssignments p seeds = do
  initial <- traverse rootRoute (pCouriers p)
  let routes0 = M.fromList initial
      root = Node ordered routes0 [] (sum (map rCost (M.elems routes0)))
      nothingNew = solutionFromRoutes p routes0 ordered
      incumbent = foldl' (\best s -> if s `betterThan` best then s else best) nothingNew seeds
  pure (incumbent, goNode (SearchState incumbent M.empty) root (const []))
  where
    cfg = pConfig p

    -- Primero los pedidos más prioritarios y urgentes: así las primeras
    -- soluciones completas ya son buenas y se poda más.
    ordered =
      sortOn
        (\o -> (Down (oPriority o), fromMaybe (1 / 0) (oDeadline o), oReady o))
        (pOrders p)

    rootRoute c = case fst (bestRoute p c []) of
      Just r -> Right (cId c, r)
      Nothing ->
        Left ("El mensajero " <> cId c <> " no puede completar sus pedidos en curso con su capacidad")

    lowerBounds = M.fromList [(oId o, minIndividualCost p o) | o <- pOrders p]
    bound n = nCost n + sum [lowerBounds M.! oId o | o <- nRemaining n]

    -- Recorrido en profundidad escrito en estilo de continuaciones: 'k'
    -- recibe el estado actualizado (mejor solución y memo) al terminar el
    -- subárbol, y los eventos se van produciendo perezosamente.
    goNode :: SearchState -> Node -> (SearchState -> [Event]) -> [Event]
    goNode ss n k = case nRemaining n of
      [] ->
        let sol = solutionFromRoutes p (nRoutes n) (nUnassigned n)
         in if sol `betterThan` ssBest ss
              then Improved sol : k ss {ssBest = sol}
              else Explored 1 : k ss
      (o : rest)
        | bound n > solPrimary (ssBest ss) + eps -> Explored 1 : k ss -- poda
        | otherwise ->
            let (children, memo', work) = expand (ssMemo ss) n o rest
             in Explored (1 + work) : goChildren ss {ssMemo = memo'} children k

    goChildren ss [] k = k ss
    goChildren ss (x : xs) k = goNode ss x (\ss' -> goChildren ss' xs k)

    -- Hijos de un nodo: el pedido 'o' va a cada mensajero compatible (si
    -- existe ruta factible) o queda sin asignar. Se exploran del más barato
    -- al más caro.
    expand memo n o rest = (sortOn nCost (skipChild : assigned), memoF, workF)
      where
        skipChild =
          n
            { nRemaining = rest
            , nUnassigned = o : nUnassigned n
            , nCost = nCost n + unassignedCost cfg o
            }
        (assigned, memoF, workF) = foldl' tryCourier ([], memo, 0) (pCouriers p)

        tryCourier acc@(kids, m, w) c
          | not (canTake c o) || reachedLimit current = acc
          | otherwise = case M.lookup key m of
              Just cached -> (addChild cached kids, m, w)
              Nothing ->
                let (result, explored) = bestRoute p c news
                 in (addChild result kids, M.insert key result m, w + explored)
          where
            current = nRoutes n M.! cId c
            news = o : rNewOrders current
            key = (cId c, S.fromList (map oId news))
            addChild Nothing ks = ks
            addChild (Just r) ks =
              n
                { nRemaining = rest
                , nRoutes = M.insert (cId c) r (nRoutes n)
                , nCost = nCost n - rCost current + rCost r
                }
                : ks

        reachedLimit current =
          maybe False (\lim -> length (rNewOrders current) >= lim) (cfgMaxOrdersPerCourier cfg)
