{-# LANGUAGE OverloadedStrings #-}

-- | Estrategias tradicionales de asignación, para comparar en el simulador
-- (objetivo específico 7 de la propuesta).
--
-- Todas recorren los pedidos en orden de llegada, deciden uno por uno sin
-- mirar el conjunto y cada mensajero atiende sus pedidos de uno en uno
-- (recoge → entrega → siguiente), como en un despacho secuencial.
module Traelo.Baselines
  ( Strategy (..)
  , strategyName
  , runBaseline
  ) where

import Data.List (minimumBy)
import qualified Data.Map.Strict as M
import Data.Ord (comparing)
import Data.Text (Text)
import Traelo.Analysis
import Traelo.Assignment
import Traelo.Problem
import Traelo.Route
import Traelo.Types

data Strategy
  = FifoQueue       -- ^ cola: el pedido va al mensajero que queda libre antes
  | NearestCourier  -- ^ el pedido va al mensajero más cercano al establecimiento
  | RoundRobin      -- ^ turnos fijos m1, m2, m3, m1, ...
  deriving (Show, Eq, Enum, Bounded)

strategyName :: Strategy -> Text
strategyName FifoQueue = "Cola FIFO"
strategyName NearestCourier = "Más cercano"
strategyName RoundRobin = "Round-robin"

data CourierState = CourierState
  { bsCourier :: CourierP
  , bsNews    :: [OrderP]  -- ^ en el orden en que se asignaron
  , bsRoute   :: Route
  }

freeAt :: CourierState -> Minutes
freeAt = rFinish . bsRoute

lastLocation :: CourierState -> Int
lastLocation st = case rVisits (bsRoute st) of
  [] -> cStart (bsCourier st)
  vs -> vLoc (last vs)

runBaseline :: Strategy -> Problem -> Maybe Solution
runBaseline strategy p = do
  states0 <- traverse initialCourier (pCouriers p)
  let (states, unassigned, _) = foldl' step (states0, [], 0) (pOrders p)
      routes = M.fromList [(cId (bsCourier st), bsRoute st) | st <- states]
  pure (solutionFromRoutes p routes (reverse unassigned))
  where
    cfg = pConfig p
    total = length (pCouriers p)

    initialCourier c = CourierState c [] <$> sequentialRoute p c []

    underLimit st = maybe True (\l -> length (bsNews st) < l) (cfgMaxOrdersPerCourier cfg)

    step (states, unassigned, pointer) o =
      let candidates =
            [ (i, st, r)
            | (i, st) <- zip [0 :: Int ..] states
            , canTake (bsCourier st) o
            , underLimit st
            , Just r <- [sequentialRoute p (bsCourier st) (bsNews st ++ [o])]
            ]
       in case choose candidates pointer o of
            Nothing -> (states, o : unassigned, pointer)
            Just (i, r) ->
              ( [ if j == i then st {bsNews = bsNews st ++ [o], bsRoute = r} else st
                | (j, st) <- zip [0 ..] states
                ]
              , unassigned
              , if strategy == RoundRobin then (i + 1) `mod` max 1 total else pointer
              )

    choose [] _ _ = Nothing
    choose cs pointer o = case strategy of
      FifoQueue ->
        pick (minimumBy (comparing (\(i, st, _) -> (freeAt st, i))) cs)
      NearestCourier ->
        pick (minimumBy (comparing (\(i, st, _) -> (distance p (lastLocation st) (oPick o), i))) cs)
      RoundRobin ->
        -- el siguiente en turno (a partir del puntero), o se vuelve a empezar
        case [x | x@(i, _, _) <- cs, i >= pointer] ++ cs of
          next : _ -> pick next
          [] -> Nothing
    pick (i, _, r) = Just (i, r)
