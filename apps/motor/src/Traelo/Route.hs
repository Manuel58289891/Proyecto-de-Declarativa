{-# LANGUAGE DeriveAnyClass #-}
{-# LANGUAGE DeriveGeneric #-}
{-# LANGUAGE OverloadedStrings #-}

-- | Route Optimization Engine (sección 7 de la propuesta).
--
-- Dado un mensajero y sus pedidos, encuentra el orden de recogidas y
-- entregas que minimiza el coste de entrega (tiempos de entrega ponderados
-- por prioridad + penalización por retraso), con Branch & Bound:
--
-- * Ramificar: en cada paso se elige la siguiente parada (recoger un pedido
--   pendiente que quepa, o entregar uno que se lleva encima). Así la
--   precedencia recogida → entrega se cumple por construcción.
-- * Acotar: coste acumulado + cota inferior del coste que falta. Si no puede
--   mejorar la mejor ruta encontrada, la rama se poda.
module Traelo.Route
  ( StopKind (..)
  , Visit (..)
  , Route (..)
  , bestRoute
  , sequentialRoute
  , routeDeliveries
  , routeAllOrders
  , ConstraintCheck (..)
  , verifyRoute
  ) where

import Control.DeepSeq (NFData)
import Control.Monad (foldM)
import qualified Data.Array as A
import Data.List (sortOn)
import qualified Data.Map.Strict as M
import qualified Data.Set as S
import Data.Text (Text)
import GHC.Generics (Generic)
import Traelo.Analysis
import Traelo.Format (fmt1, showT)
import Traelo.Problem
import Traelo.Types

data StopKind = PickupStop | DropoffStop
  deriving (Show, Eq, Generic, NFData)

-- | Una parada ya planificada.
data Visit = Visit
  { vKind      :: !StopKind
  , vOrder     :: !OrderP
  , vLoc       :: !Int
  , vArrival   :: !Minutes  -- ^ llegada
  , vStart     :: !Minutes  -- ^ inicio del servicio (tras esperar la preparación)
  , vDeparture :: !Minutes  -- ^ salida
  , vDistance  :: !Meters   -- ^ distancia acumulada al llegar
  , vLoadAfter :: !Int      -- ^ pedidos a bordo tras la parada
  }
  deriving (Show, Generic, NFData)

data Route = Route
  { rCourier   :: !CourierP
  , rNewOrders :: ![OrderP]  -- ^ pedidos nuevos asignados en esta optimización
  , rVisits    :: ![Visit]
  , rCost      :: !Double
  , rDistance  :: !Meters
  , rFinish    :: !Minutes
  , rMaxLoad   :: !Int
  , rMaxWeight :: !Double
  , rMaxVolume :: !Double
  }
  deriving (Show, Generic, NFData)

------------------------------------------------------------------------
-- Estado parcial de una ruta durante la búsqueda

data St = St
  { sLoc     :: !Int
  , sTime    :: !Minutes
  , sDist    :: !Meters
  , sCount   :: !Int
  , sW       :: !Double
  , sV       :: !Double
  , sToPick  :: [OrderP]
  , sToDrop  :: [OrderP]
  , sCost    :: !Double
  , sVisits  :: [Visit]  -- ^ en orden inverso
  , sMaxLoad :: !Int
  , sMaxW    :: !Double
  , sMaxV    :: !Double
  }

-- | La ruta empieza en la ubicación actual del mensajero, cuando queda
-- disponible, llevando los pedidos ya recogidos.
initialState :: CourierP -> [OrderP] -> St
initialState c news =
  St
    { sLoc = cStart c
    , sTime = cAvail c
    , sDist = 0
    , sCount = n
    , sW = w
    , sV = v
    , sToPick = cAccepted c ++ news
    , sToDrop = carried
    , sCost = 0
    , sVisits = []
    , sMaxLoad = n
    , sMaxW = w
    , sMaxV = v
    }
  where
    carried = cCarried c
    n = length carried
    w = sum (map oWeight carried)
    v = sum (map oVolume carried)

-- | ¿Cabe un pedido más a bordo? (cantidad, peso y volumen)
fits :: CourierP -> St -> OrderP -> Bool
fits c st o =
  sCount st + 1 <= cMaxOrders c
    && sW st + oWeight o <= cMaxW c + eps
    && sV st + oVolume o <= cMaxV c + eps

without :: OrderP -> [OrderP] -> [OrderP]
without o = filter (/= o)

pickUp :: Problem -> St -> OrderP -> St
pickUp p st o =
  st
    { sLoc = l
    , sTime = dep
    , sDist = d
    , sCount = n
    , sW = w
    , sV = v
    , sToPick = without o (sToPick st)
    , sToDrop = o : sToDrop st
    , sVisits = Visit PickupStop o l arr begin dep d n : sVisits st
    , sMaxLoad = max (sMaxLoad st) n
    , sMaxW = max (sMaxW st) w
    , sMaxV = max (sMaxV st) v
    }
  where
    l = oPick o
    arr = sTime st + travel p (sLoc st) l
    begin = max arr (oReady o) -- espera si el pedido aún no está listo
    dep = begin + serviceMinutes p
    d = sDist st + distance p (sLoc st) l
    n = sCount st + 1
    w = sW st + oWeight o
    v = sV st + oVolume o

dropOff :: Problem -> St -> OrderP -> St
dropOff p st o =
  st
    { sLoc = l
    , sTime = dep
    , sDist = d
    , sCount = n
    , sW = sW st - oWeight o
    , sV = sV st - oVolume o
    , sToDrop = without o (sToDrop st)
    , sCost = sCost st + deliveryCost (pConfig p) o arr
    , sVisits = Visit DropoffStop o l arr arr dep d n : sVisits st
    }
  where
    l = oDrop o
    arr = sTime st + travel p (sLoc st) l
    dep = arr + serviceMinutes p
    d = sDist st + distance p (sLoc st) l
    n = sCount st - 1

finished :: St -> Bool
finished st = null (sToPick st) && null (sToDrop st)

-- | Cota inferior del coste que falta: cada pedido pendiente se entrega,
-- como muy pronto, yendo directamente a él desde la posición actual.
lowerBound :: Problem -> St -> Double
lowerBound p st = sum (map dropLB (sToDrop st)) + sum (map pickLB (sToPick st))
  where
    cfg = pConfig p
    dropLB o = deliveryCost cfg o (sTime st + travel p (sLoc st) (oDrop o))
    pickLB o =
      deliveryCost cfg o $
        max (sTime st + travel p (sLoc st) (oPick o)) (oReady o)
          + serviceMinutes p
          + travel p (oPick o) (oDrop o)

successors :: Problem -> CourierP -> St -> [St]
successors p c st =
  [pickUp p st o | o <- sToPick st, fits c st o]
    ++ [dropOff p st o | o <- sToDrop st]

data Acc = Acc !Double !(Maybe St) !Int

-- | Ruta óptima para un mensajero con sus pedidos en curso más los pedidos
-- nuevos indicados. Devuelve 'Nothing' si no existe ninguna secuencia
-- factible, junto con la cantidad de nodos explorados.
bestRoute :: Problem -> CourierP -> [OrderP] -> (Maybe Route, Int)
bestRoute p c news = (toRoute c news <$> found, explored)
  where
    Acc _ found explored = go (Acc (1 / 0) Nothing 0) (initialState c news)

    go (Acc best sol k) st
      | finished st =
          if sCost st < best - eps
            then Acc (sCost st) (Just st) (k + 1)
            else Acc best sol (k + 1)
      | sCost st + lowerBound p st >= best - eps = Acc best sol (k + 1) -- poda
      | otherwise =
          foldl'
            go
            (Acc best sol (k + 1))
            (sortOn (\s -> sCost s + lowerBound p s) (successors p c st))

toRoute :: CourierP -> [OrderP] -> St -> Route
toRoute c news st =
  Route
    { rCourier = c
    , rNewOrders = news
    , rVisits = visits
    , rCost = sCost st
    , rDistance = sDist st
    , rFinish = if null visits then cAvail c else sTime st
    , rMaxLoad = sMaxLoad st
    , rMaxWeight = sMaxW st
    , rMaxVolume = sMaxV st
    }
  where
    visits = reverse (sVisits st)

-- | Ruta "tradicional": entrega lo que lleva y luego atiende cada pedido de
-- uno en uno (recoge y entrega) en el orden en que se asignaron.
sequentialRoute :: Problem -> CourierP -> [OrderP] -> Maybe Route
sequentialRoute p c news = toRoute c news <$> (foldM step (initialState c news) stops >>= done)
  where
    stops =
      [(DropoffStop, o) | o <- cCarried c]
        ++ concat [[(PickupStop, o), (DropoffStop, o)] | o <- cAccepted c ++ news]
    step st (PickupStop, o)
      | o `elem` sToPick st && fits c st o = Just (pickUp p st o)
    step st (DropoffStop, o)
      | o `elem` sToDrop st = Just (dropOff p st o)
    step _ _ = Nothing
    done st = if finished st then Just st else Nothing

-- | Pedido y minuto de entrega de cada entrega de la ruta.
routeDeliveries :: Route -> [(OrderP, Minutes)]
routeDeliveries r = [(vOrder v, vArrival v) | v <- rVisits r, vKind v == DropoffStop]

-- | Todos los pedidos de la ruta: en curso y nuevos.
routeAllOrders :: Route -> [OrderP]
routeAllOrders r = cCarried c ++ cAccepted c ++ rNewOrders r
  where
    c = rCourier r

------------------------------------------------------------------------
-- Verificación independiente de restricciones (sección 7.2)

data ConstraintCheck = ConstraintCheck
  { ccName   :: Text
  , ccOk     :: Bool
  , ccDetail :: Text
  }

-- | Comprueba, sobre la ruta ya construida, que se cumplen las
-- restricciones de recorrido. Es independiente del algoritmo que la generó.
verifyRoute :: Problem -> Route -> [ConstraintCheck]
verifyRoute p r = [precedence, capacity, initial, preparation, deadlines]
  where
    c = rCourier r
    vs = rVisits r
    indexed = zip [0 :: Int ..] vs
    positions kind = M.fromListWith (++) [(oId (vOrder v), [i]) | (i, v) <- indexed, vKind v == kind]
    picks = positions PickupStop
    drops = positions DropoffStop
    carriedIds = S.fromList (map oId (cCarried c))

    orderOk o = case (M.lookup (oId o) picks, M.lookup (oId o) drops) of
      (Nothing, Just [_]) -> oId o `S.member` carriedIds
      (Just [i], Just [j]) -> i < j && not (oId o `S.member` carriedIds)
      _ -> False
    badOrders = [oId o | o <- routeAllOrders r, not (orderOk o)]
    precedence =
      ConstraintCheck
        "precedencia"
        (null badOrders)
        ( if null badOrders
            then "Cada pedido se recoge una vez antes de entregarse y se entrega una vez"
            else "Pedidos con recogida/entrega inválida: " <> showT badOrders
        )

    loads =
      scanl
        step
        (length (cCarried c), sum (map oWeight (cCarried c)), sum (map oVolume (cCarried c)))
        vs
    step (n, w, v) vis = case vKind vis of
      PickupStop -> (n + 1, w + oWeight (vOrder vis), v + oVolume (vOrder vis))
      DropoffStop -> (n - 1, w - oWeight (vOrder vis), v - oVolume (vOrder vis))
    overloaded =
      [ () | (n, w, v) <- loads, n > cMaxOrders c || w > cMaxW c + eps || v > cMaxV c + eps
      ]
    capacity =
      ConstraintCheck
        "capacidad"
        (null overloaded)
        ( "Máximo a bordo: " <> showT (rMaxLoad r) <> "/" <> showT (cMaxOrders c) <> " pedidos, "
            <> fmt1 (rMaxWeight r) <> "/" <> fmt1 (cMaxW c) <> " kg, "
            <> fmt1 (rMaxVolume r) <> "/" <> fmt1 (cMaxV c) <> " L"
        )

    departures = (cStart c, cAvail c) : [(vLoc v, vDeparture v) | v <- vs]
    timesOk =
      and
        [ abs (vArrival v - (t + travel p l (vLoc v))) < 1e-6
        | ((l, t), v) <- zip departures vs
        ]
    initial =
      ConstraintCheck
        "ubicacion_inicial"
        timesOk
        ("El recorrido parte de " <> pLocIdsText p (cStart c) <> " en el minuto " <> fmt1 (cAvail c))

    earlyPickups = [oId (vOrder v) | v <- vs, vKind v == PickupStop, vStart v < oReady (vOrder v) - eps]
    preparation =
      ConstraintCheck
        "tiempo_preparacion"
        (null earlyPickups)
        ( if null earlyPickups
            then "Ninguna recogida ocurre antes de que el pedido esté listo"
            else "Recogidas antes de estar listas: " <> showT earlyPickups
        )

    lates = [(o, lateness o t) | (o, t) <- routeDeliveries r, lateness o t > eps]
    deadlines =
      ConstraintCheck
        "tiempo_maximo_entrega"
        (null lates)
        ( if null lates
            then "Todas las entregas llegan dentro de su tiempo máximo"
            else
              showT (length lates)
                <> " entrega(s) con retraso (restricción blanda, penalizada): "
                <> mconcat [oId o <> " +" <> fmt1 m <> " min; " | (o, m) <- lates]
        )

pLocIdsText :: Problem -> Int -> Text
pLocIdsText p i = pLocIds p A.! i
