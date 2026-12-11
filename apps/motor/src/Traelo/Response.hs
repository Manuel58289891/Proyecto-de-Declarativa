{-# LANGUAGE OverloadedStrings #-}

-- | Construcción de la respuesta JSON que recibe el backend
-- (secciones 6.5 y 7.4 de la propuesta).
module Traelo.Response
  ( renderOutcome
  , renderErrors
  ) where

import Data.Aeson (Value, object, (.=))
import qualified Data.Array as A
import qualified Data.Map.Strict as M
import Data.Text (Text)
import qualified Data.Text as T
import Traelo.Analysis
import Traelo.Assignment
import Traelo.Engine
import Traelo.Format
import Traelo.Metrics
import Traelo.Problem
import Traelo.Route
import Traelo.Types (Config (..))

renderErrors :: Text -> [Text] -> Value
renderErrors msg details = object ["error" .= msg, "details" .= details]

renderOutcome :: Problem -> Outcome -> Value
renderOutcome p out =
  object
    [ "status" .= (if outProvenOptimal out then "optimal" else "time_limit_reached" :: Text)
    , "provenOptimal" .= outProvenOptimal out
    , "objective"
        .= object
          [ "cost" .= round2 (solPrimary sol)
          , "makespanMinutes" .= round2 (solMakespan sol)
          ]
    , "assignments" .= map (renderRoute p) active
    , "unassigned"
        .= [ object ["orderId" .= oId o, "reasons" .= unassignedReasons p (outProvenOptimal out) o]
           | o <- solUnassigned sol
           ]
    , "metrics" .= metricsJson (computeMetrics p sol)
    , "search"
        .= object
          [ "algorithm" .= ("branch_and_bound" :: Text)
          , "nodesExplored" .= outNodes out
          , "improvements" .= outImprovements out
          , "elapsedMs" .= round2 (outElapsedMs out)
          ]
    , "justification" .= justification p out
    , "analysis" .= renderAnalysis p
    ]
  where
    sol = outSolution out
    active = filter (not . null . rVisits) (M.elems (solRoutes sol))

locName :: Problem -> Int -> Text
locName p i = pLocIds p A.! i

renderRoute :: Problem -> Route -> Value
renderRoute p r =
  object
    [ "courierId" .= cId c
    , "newOrders" .= map oId (rNewOrders r)
    , "inProgressOrders" .= map oId (cCarried c ++ cAccepted c)
    , "route" .= map visit (rVisits r)
    , "pickupOrder" .= [oId (vOrder v) | v <- rVisits r, vKind v == PickupStop]
    , "deliveryOrder" .= [oId (vOrder v) | v <- rVisits r, vKind v == DropoffStop]
    , "totalDistanceM" .= round2 (rDistance r)
    , "startAt" .= round2 (cAvail c)
    , "finishAt" .= round2 (rFinish r)
    , "totalMinutes" .= round2 (rFinish r - cAvail c)
    , "logisticCost" .= round2 (rCost r)
    , "capacityUsed"
        .= object
          [ "maxSimultaneousOrders" .= rMaxLoad r
          , "maxOrders" .= cMaxOrders c
          , "maxWeightKg" .= round2 (rMaxWeight r)
          , "weightCapacityKg" .= cMaxW c
          , "maxVolumeL" .= round2 (rMaxVolume r)
          , "volumeCapacityL" .= cMaxV c
          ]
    , "deliveries"
        .= [ object
               [ "orderId" .= oId o
               , "deliveredAt" .= round2 t
               , "deadline" .= oDeadline o
               , "lateMinutes" .= round2 (lateness o t)
               ]
           | (o, t) <- routeDeliveries r
           ]
    , "constraints"
        .= [ object ["name" .= ccName k, "ok" .= ccOk k, "detail" .= ccDetail k]
           | k <- verifyRoute p r
           ]
    ]
  where
    c = rCourier r
    visit v =
      object
        [ "type" .= (if vKind v == PickupStop then "pickup" else "dropoff" :: Text)
        , "orderId" .= oId (vOrder v)
        , "locationId" .= locName p (vLoc v)
        , "arrival" .= round2 (vArrival v)
        , "serviceStart" .= round2 (vStart v)
        , "departure" .= round2 (vDeparture v)
        , "waitMinutes" .= round2 (vStart v - vArrival v)
        , "cumulativeDistanceM" .= round2 (vDistance v)
        , "loadAfter" .= vLoadAfter v
        ]

-- | Explicación en lenguaje natural de la distribución elegida.
justification :: Problem -> Outcome -> [Text]
justification p out =
  [searchLine, objectiveLine]
    ++ concatMap routeLine active
    ++ [ "Pedido " <> oId o <> " sin asignar: " <> T.intercalate " " (unassignedReasons p (outProvenOptimal out) o)
       | o <- solUnassigned sol
       ]
    ++ [ "Criterio secundario (equilibrio): entre distribuciones de igual coste se prefiere la que"
           <> " termina antes; nunca se aumenta el coste solo para repartir más uniforme."
       ]
  where
    sol = outSolution out
    active = filter (not . null . rNewOrders) (M.elems (solRoutes sol))
    searchLine
      | outProvenOptimal out =
          "Búsqueda Branch & Bound completa en " <> fmt1 (outElapsedMs out) <> " ms ("
            <> showT (outNodes out) <> " nodos): la distribución es óptima para el modelo de coste."
      | otherwise =
          "Se alcanzó el límite de " <> showT (cfgTimeLimitMs (pConfig p)) <> " ms tras explorar "
            <> showT (outNodes out) <> " nodos: se devuelve la mejor distribución encontrada"
            <> " (puede no ser la óptima)."
    objectiveLine =
      "Objetivo: entregas lo más rápidas posible (suma de minutos de entrega ponderada por prioridad,"
        <> " con penalización por retraso). Coste total: " <> fmt2 (solPrimary sol) <> "."
    routeLine r =
      let c = rCourier r
          base = maybe 0 rCost (fst (bestRoute p c []))
          delivered = [(o, t) | (o, t) <- routeDeliveries r, o `elem` rNewOrders r]
       in [ "Mensajero " <> cId c <> " atiende " <> T.intercalate ", " (map oId (rNewOrders r))
              <> " en una ruta de " <> showT (length (rVisits r)) <> " paradas ("
              <> fmt1 (rDistance r / 1000) <> " km, termina en el minuto " <> fmt1 (rFinish r)
              <> "). Entregas: "
              <> T.intercalate ", " [oId o <> " en min " <> fmt1 t | (o, t) <- delivered]
              <> ". Coste añadido a su ruta: " <> fmt2 (rCost r - base) <> "."
          ]

renderAnalysis :: Problem -> Value
renderAnalysis p =
  object
    [ "couriers"
        .= [ object
               [ "courierId" .= csId cs
               , "status" .= csStatus cs
               , "activeOrders" .= csActiveOrders cs
               , "remainingSlots" .= csRemainingSlots cs
               , "remainingWeightKg" .= round2 (csRemainingWeightKg cs)
               , "remainingVolumeL" .= round2 (csRemainingVolumeL cs)
               , "compatibleOrders" .= csCompatibleOrders cs
               ]
           | cs <- couriers
           ]
    , "orders"
        .= [ object
               [ "orderId" .= osId os
               , "compatibleCouriers" .= osCompatibleCouriers os
               , "directDistanceM" .= round2 (osDirectDistanceM os)
               , "directMinutes" .= round2 (osDirectMinutes os)
               , "closestCourier" .= osBestCourier os
               , "earliestPossibleDelivery" .= fmap round2 (osEarliestDelivery os)
               , "estimatedCost" .= round2 (osEstimatedCost os)
               ]
           | os <- orders
           ]
    ]
  where
    (couriers, orders) = analyze p
