{-# LANGUAGE OverloadedStrings #-}

-- | Logistics Analysis Engine (sección 5.2 de la propuesta).
--
-- Funciones puras que preparan la información para los optimizadores:
-- tiempos y distancias, costes, compatibilidad mensajero-pedido, capacidad
-- restante y cotas inferiores de coste.
module Traelo.Analysis
  ( eps
  , travel
  , distance
  , serviceMinutes
  , priorityWeight
  , lateness
  , deliveryCost
  , unassignedCost
  , Incompatibility (..)
  , incompatibilities
  , canTake
  , describeIncompatibility
  , earliestDelivery
  , minIndividualCost
  , unassignedReasons
  , CourierSummary (..)
  , OrderSummary (..)
  , analyze
  ) where

import Data.Array.Unboxed ((!))
import Data.List (minimumBy)
import Data.Ord (comparing)
import qualified Data.Set as S
import Data.Text (Text)
import qualified Data.Text as T
import Traelo.Format (fmt1, showT)
import Traelo.Problem
import Traelo.Types

eps :: Double
eps = 1e-9

-- | Minutos de viaje entre dos ubicaciones (matriz enviada por el backend).
travel :: Problem -> Int -> Int -> Minutes
travel p i j = pTime p ! (i, j)

-- | Metros entre dos ubicaciones (matriz enviada por el backend).
distance :: Problem -> Int -> Int -> Meters
distance p i j = pDist p ! (i, j)

serviceMinutes :: Problem -> Minutes
serviceMinutes = cfgServiceMinutes . pConfig

-- | La prioridad actúa como peso en el coste.
priorityWeight :: OrderP -> Double
priorityWeight = fromIntegral . oPriority

-- | Minutos de retraso respecto al tiempo máximo de entrega (si existe).
lateness :: OrderP -> Minutes -> Minutes
lateness o t = maybe 0 (\dl -> max 0 (t - dl)) (oDeadline o)

-- | Coste de entregar el pedido en el minuto @t@:
--
-- > prioridad * t  +  penalizaciónRetraso * prioridad * retraso
--
-- Minimizar la suma de estos costes = entregas lo más rápidas posible,
-- pesando más los pedidos prioritarios y castigando los retrasos
-- (el tiempo máximo es una restricción blanda).
deliveryCost :: Config -> OrderP -> Minutes -> Double
deliveryCost cfg o t = w * t + cfgLatePenalty cfg * w * lateness o t
  where
    w = priorityWeight o

-- | Coste de no atender un pedido.
unassignedCost :: Config -> OrderP -> Double
unassignedCost cfg o = cfgUnassignedPenalty cfg * priorityWeight o

------------------------------------------------------------------------
-- Compatibilidad

data Incompatibility
  = NotAvailable CourierStatus
  | MissingCapabilities [Text]
  | TooHeavy
  | TooBulky
  | NoCapacity
  deriving (Show, Eq)

-- | Motivos por los que un mensajero no puede recibir un pedido nuevo.
incompatibilities :: CourierP -> OrderP -> [Incompatibility]
incompatibilities c o =
  concat
    [ [NotAvailable (cStatus c) | cStatus c /= Available]
    , [MissingCapabilities missing | not (null missing)]
    , [TooHeavy | oWeight o > cMaxW c + eps]
    , [TooBulky | oVolume o > cMaxV c + eps]
    , [NoCapacity | cMaxOrders c < 1]
    ]
  where
    missing = S.toList (oReqs o `S.difference` cCaps c)

canTake :: CourierP -> OrderP -> Bool
canTake c o = null (incompatibilities c o)

describeIncompatibility :: CourierP -> OrderP -> Incompatibility -> Text
describeIncompatibility c o i =
  cId c <> ": " <> case i of
    NotAvailable st -> "no está disponible para pedidos nuevos (estado " <> statusText st <> ")"
    MissingCapabilities xs -> "no cumple los requisitos: " <> T.intercalate ", " xs
    TooHeavy -> "el pedido pesa " <> fmt1 (oWeight o) <> " kg y su capacidad es " <> fmt1 (cMaxW c) <> " kg"
    TooBulky -> "el pedido ocupa " <> fmt1 (oVolume o) <> " L y su capacidad es " <> fmt1 (cMaxV c) <> " L"
    NoCapacity -> "su capacidad máxima de pedidos es 0"

statusText :: CourierStatus -> Text
statusText Available = "available"
statusText Busy = "busy"
statusText Offline = "offline"

------------------------------------------------------------------------
-- Estimaciones

-- | Momento más temprano en que el mensajero podría entregar el pedido si
-- fuera directamente a recogerlo y luego a entregarlo. Es una cota inferior
-- válida si los tiempos cumplen la desigualdad triangular.
earliestDelivery :: Problem -> CourierP -> OrderP -> Minutes
earliestDelivery p c o =
  max (cAvail c + travel p (cStart c) (oPick o)) (oReady o)
    + serviceMinutes p
    + travel p (oPick o) (oDrop o)

-- | Cota inferior del coste que aportará un pedido a cualquier solución:
-- o se entrega (como mínimo en su entrega más temprana posible) o se paga
-- la penalización por no atenderlo.
minIndividualCost :: Problem -> OrderP -> Double
minIndividualCost p o =
  minimum
    ( unassignedCost cfg o
        : [deliveryCost cfg o (earliestDelivery p c o) | c <- pCouriers p, canTake c o]
    )
  where
    cfg = pConfig p

-- | Explicación de por qué un pedido quedó sin asignar.
unassignedReasons :: Problem -> Bool -> OrderP -> [Text]
unassignedReasons p provenOptimal o
  | null compatibles =
      "Ningún mensajero puede atenderlo:"
        : [describeIncompatibility c o i | c <- pCouriers p, i <- incompatibilities c o]
        ++ ["No hay mensajeros activos" | null (pCouriers p)]
  | not provenOptimal =
      [ "Hay mensajeros compatibles ("
          <> T.intercalate ", " (map cId compatibles)
          <> "), pero la búsqueda se detuvo por el límite de tiempo sin llegar a incluirlo."
          <> " Con un timeLimitMs mayor podría asignarse"
          <> limitNote
      ]
  | otherwise =
      [ "Hay mensajeros compatibles ("
          <> T.intercalate ", " (map cId compatibles)
          <> "), pero incluirlo empeoraba la solución: su coste superaba la penalización"
          <> " por no atenderlo o no cabía en ninguna ruta factible"
          <> limitNote
      ]
  where
    compatibles = filter (`canTake` o) (pCouriers p)
    limitNote =
      maybe
        ""
        (\l -> " (límite de " <> showT l <> " pedidos nuevos por mensajero)")
        (cfgMaxOrdersPerCourier (pConfig p))

------------------------------------------------------------------------
-- Resumen del análisis inicial

data CourierSummary = CourierSummary
  { csId                :: CourierId
  , csStatus            :: CourierStatus
  , csActiveOrders      :: Int
  , csRemainingSlots    :: Int
  , csRemainingWeightKg :: Double
  , csRemainingVolumeL  :: Double
  , csCompatibleOrders  :: [OrderId]
  }

data OrderSummary = OrderSummary
  { osId                 :: OrderId
  , osCompatibleCouriers :: [CourierId]
  , osDirectDistanceM    :: Meters
  , osDirectMinutes      :: Minutes
  , osBestCourier        :: Maybe CourierId
  , osEarliestDelivery   :: Maybe Minutes
  , osEstimatedCost      :: Double
  }

analyze :: Problem -> ([CourierSummary], [OrderSummary])
analyze p = (map courierSummary (pCouriers p), map orderSummary (pOrders p))
  where
    cfg = pConfig p

    courierSummary c =
      let carried = cCarried c
       in CourierSummary
            { csId = cId c
            , csStatus = cStatus c
            , csActiveOrders = length carried + length (cAccepted c)
            , csRemainingSlots = cMaxOrders c - length carried
            , csRemainingWeightKg = cMaxW c - sum (map oWeight carried)
            , csRemainingVolumeL = cMaxV c - sum (map oVolume carried)
            , csCompatibleOrders = [oId o | o <- pOrders p, canTake c o]
            }

    orderSummary o =
      let compatibles = [c | c <- pCouriers p, canTake c o]
          best =
            if null compatibles
              then Nothing
              else Just (minimumBy (comparing (\c -> earliestDelivery p c o)) compatibles)
       in OrderSummary
            { osId = oId o
            , osCompatibleCouriers = map cId compatibles
            , osDirectDistanceM = distance p (oPick o) (oDrop o)
            , osDirectMinutes = travel p (oPick o) (oDrop o)
            , osBestCourier = cId <$> best
            , osEarliestDelivery = (\c -> earliestDelivery p c o) <$> best
            , osEstimatedCost = maybe (unassignedCost cfg o) (\c -> deliveryCost cfg o (earliestDelivery p c o)) best
            }
