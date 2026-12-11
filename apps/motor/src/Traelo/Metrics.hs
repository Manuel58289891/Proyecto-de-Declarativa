{-# LANGUAGE OverloadedStrings #-}

-- | Indicadores de evaluación (sección 11 de la propuesta).
module Traelo.Metrics
  ( Metrics (..)
  , computeMetrics
  , metricsJson
  ) where

import Data.Aeson (Value, object, (.=))
import qualified Data.Map.Strict as M
import Traelo.Analysis (eps, lateness)
import Traelo.Assignment
import Traelo.Format (round2)
import Traelo.Problem
import Traelo.Route
import Traelo.Types

data Metrics = Metrics
  { mServed      :: Int     -- ^ pedidos nuevos atendidos
  , mTotal       :: Int     -- ^ pedidos nuevos recibidos
  , mAvgDelivery :: Double  -- ^ minuto promedio de entrega
  , mMaxDelivery :: Double
  , mDistanceKm  :: Double
  , mLate        :: Int
  , mLateness    :: Double  -- ^ minutos de retraso acumulados
  , mLoadStdDev  :: Double  -- ^ desviación estándar de pedidos por mensajero
  , mUtilization :: Double  -- ^ uso medio de capacidad (0..1)
  , mCost        :: Double
  }

computeMetrics :: Problem -> Solution -> Metrics
computeMetrics p sol =
  Metrics
    { mServed = sum (map (length . rNewOrders) routes)
    , mTotal = length (pOrders p)
    , mAvgDelivery = mean times
    , mMaxDelivery = maximum (0 : times)
    , mDistanceKm = sum (map rDistance routes) / 1000
    , mLate = length lates
    , mLateness = sum lates
    , mLoadStdDev = stdDev loads
    , mUtilization =
        mean
          [ fromIntegral (rMaxLoad r) / fromIntegral (cMaxOrders (rCourier r))
          | r <- routes
          , not (null (rVisits r))
          , cMaxOrders (rCourier r) > 0
          ]
    , mCost = solPrimary sol
    }
  where
    routes = M.elems (solRoutes sol)
    deliveries = concatMap routeDeliveries routes
    times = map snd deliveries
    lates = [l | (o, t) <- deliveries, let l = lateness o t, l > eps]
    loads =
      [ fromIntegral (length (routeAllOrders r))
      | r <- routes
      , cStatus (rCourier r) == Available
      ]

mean :: [Double] -> Double
mean [] = 0
mean xs = sum xs / fromIntegral (length xs)

stdDev :: [Double] -> Double
stdDev [] = 0
stdDev xs = sqrt (mean [(x - m) * (x - m) | x <- xs])
  where
    m = mean xs

metricsJson :: Metrics -> Value
metricsJson m =
  object
    [ "servedOrders" .= mServed m
    , "totalOrders" .= mTotal m
    , "avgDeliveryMinutes" .= round2 (mAvgDelivery m)
    , "maxDeliveryMinutes" .= round2 (mMaxDelivery m)
    , "totalDistanceKm" .= round2 (mDistanceKm m)
    , "lateOrders" .= mLate m
    , "totalLatenessMinutes" .= round2 (mLateness m)
    , "loadStdDev" .= round2 (mLoadStdDev m)
    , "capacityUtilization" .= round2 (mUtilization m)
    , "cost" .= round2 (mCost m)
    ]
