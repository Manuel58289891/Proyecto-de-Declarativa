{-# LANGUAGE OverloadedStrings #-}

-- | Validación de los datos de entrada (responsabilidad del módulo de
-- modelado, sección 5.1). Devuelve todos los errores encontrados, no solo
-- el primero, usando 'Either'.
module Traelo.Validation
  ( validate
  ) where

import Data.Array (listArray)
import Data.Array.Unboxed (UArray)
import qualified Data.Array.Unboxed as U
import qualified Data.Map.Strict as M
import qualified Data.Set as S
import Data.Text (Text)
import Traelo.Analysis (eps)
import Traelo.Format (fmt1, showT)
import Traelo.Problem
import Traelo.Types

validate :: Request -> Either [Text] Problem
validate req
  | null errors = Right problem
  | otherwise = Left errors
  where
    locs = reqLocations req
    n = length locs
    index = M.fromList (zip (map locId locs) [0 ..])
    known l = M.member l index
    orders = reqOrders req
    couriers = reqCouriers req
    cfg = reqConfig req
    orderIds = S.fromList (map ordId orders)

    errors =
      concat
        [ locationErrors
        , matrixErrors "timeMatrix" (reqTimeMatrix req)
        , matrixErrors "distanceMatrix" (reqDistanceMatrix req)
        , orderErrors
        , courierErrors
        , progressErrors
        , loadErrors
        , configErrors
        ]

    locationErrors =
      ["Debe enviarse al menos una ubicación" | null locs]
        ++ ["Ubicación duplicada: " <> l | l <- duplicates (map locId locs)]

    matrixErrors :: Text -> [[Double]] -> [Text]
    matrixErrors name m
      | length m /= n =
          [name <> " debe tener " <> showT n <> " filas (una por ubicación) y tiene " <> showT (length m)]
      | otherwise =
          [ name <> ": la fila " <> showT i <> " debe tener " <> showT n <> " columnas"
          | (i, row) <- zip [0 :: Int ..] m
          , length row /= n
          ]
            ++ [ name <> " contiene valores negativos o inválidos"
               | any (\x -> isNaN x || isInfinite x || x < 0) (concat m)
               ]

    orderErrors =
      ["Pedido duplicado: " <> i | i <- duplicates (map ordId orders)]
        ++ concatMap orderError orders

    orderError o =
      let who = "Pedido " <> ordId o <> ": "
       in concat
            [ [who <> "ubicación de recogida desconocida " <> ordPickup o | not (known (ordPickup o))]
            , [who <> "ubicación de entrega desconocida " <> ordDropoff o | not (known (ordDropoff o))]
            , [who <> "la prioridad debe ser >= 1" | ordPriority o < 1]
            , [who <> "el peso no puede ser negativo" | ordWeightKg o < 0]
            , [who <> "el volumen no puede ser negativo" | ordVolumeL o < 0]
            , [who <> "readyAt no puede ser negativo" | ordReadyAt o < 0]
            ]

    courierErrors =
      ["Mensajero duplicado: " <> i | i <- duplicates (map couId couriers)]
        ++ concatMap courierError couriers

    courierError c =
      let who = "Mensajero " <> couId c <> ": "
       in concat
            [ [who <> "ubicación desconocida " <> couLocation c | not (known (couLocation c))]
            , [who <> "maxOrders no puede ser negativo" | couMaxOrders c < 0]
            , [who <> "maxWeightKg no puede ser negativo" | couMaxWeightKg c < 0]
            , [who <> "maxVolumeL no puede ser negativo" | couMaxVolumeL c < 0]
            , [who <> "availableAt no puede ser negativo" | couAvailableAt c < 0]
            , [ who <> "está offline pero tiene pedidos en curso"
              | couStatus c == Offline
              , not (null (couInProgress c))
              ]
            ]

    progressRefs = [(ipOrderId ip, couId c) | c <- couriers, ip <- couInProgress c]

    progressErrors =
      [ "Pedido en curso desconocido: " <> o <> " (mensajero " <> c <> ")"
      | (o, c) <- progressRefs
      , not (S.member o orderIds)
      ]
        ++ [ "El pedido " <> o <> " aparece en curso en más de un mensajero"
           | o <- duplicates (map fst progressRefs)
           ]

    -- Lo que un mensajero ya lleva a bordo debe caber en su vehículo.
    loadErrors = concatMap loadError couriers

    loadError c =
      let who = "Mensajero " <> couId c <> ": "
          pickedUp = S.fromList [ipOrderId ip | ip <- couInProgress c, ipStage ip == PickedUp]
          carried = [o | o <- orders, S.member (ordId o) pickedUp]
          weight = sum (map ordWeightKg carried)
          volume = sum (map ordVolumeL carried)
       in concat
            [ [ who <> "lleva a bordo " <> showT (length carried) <> " pedidos y su máximo es " <> showT (couMaxOrders c)
              | length carried > couMaxOrders c
              ]
            , [ who <> "lleva a bordo " <> fmt1 weight <> " kg y su capacidad es " <> fmt1 (couMaxWeightKg c) <> " kg"
              | weight > couMaxWeightKg c + eps
              ]
            , [ who <> "lleva a bordo " <> fmt1 volume <> " L y su capacidad es " <> fmt1 (couMaxVolumeL c) <> " L"
              | volume > couMaxVolumeL c + eps
              ]
            ]

    configErrors =
      concat
        [ ["config.timeLimitMs debe ser > 0" | cfgTimeLimitMs cfg <= 0]
        , ["config.latePenaltyPerMinute no puede ser negativo" | cfgLatePenalty cfg < 0]
        , ["config.unassignedPenalty no puede ser negativo" | cfgUnassignedPenalty cfg < 0]
        , ["config.maxOrdersPerCourier debe ser >= 1" | maybe False (< 1) (cfgMaxOrdersPerCourier cfg)]
        , ["config.serviceMinutes no puede ser negativo" | cfgServiceMinutes cfg < 0]
        ]

    -- Construcción del problema: por evaluación perezosa solo se calcula
    -- cuando no hubo errores.
    idx l = index M.! l

    matrix :: [[Double]] -> UArray (Int, Int) Double
    matrix m = U.listArray ((0, 0), (n - 1, n - 1)) (concat m)

    toOrderP o =
      OrderP
        { oId = ordId o
        , oPick = idx (ordPickup o)
        , oDrop = idx (ordDropoff o)
        , oWeight = ordWeightKg o
        , oVolume = ordVolumeL o
        , oPriority = ordPriority o
        , oReady = ordReadyAt o
        , oDeadline = ordDeadline o
        , oReqs = S.fromList (ordRequirements o)
        , oRaw = o
        }

    orderMap = M.fromList [(ordId o, toOrderP o) | o <- orders]
    inProgressIds = S.fromList (map fst progressRefs)

    inStage c st = [orderMap M.! ipOrderId ip | ip <- couInProgress c, ipStage ip == st]

    toCourierP c =
      CourierP
        { cId = couId c
        , cStart = idx (couLocation c)
        , cAvail = couAvailableAt c
        , cStatus = couStatus c
        , cMaxOrders = couMaxOrders c
        , cMaxW = couMaxWeightKg c
        , cMaxV = couMaxVolumeL c
        , cCaps = S.fromList (couCapabilities c)
        , cAccepted = inStage c Accepted
        , cCarried = inStage c PickedUp
        , cRaw = c
        }

    problem =
      Problem
        { pLocIds = listArray (0, n - 1) (map locId locs)
        , pTime = matrix (reqTimeMatrix req)
        , pDist = matrix (reqDistanceMatrix req)
        , pOrders = [toOrderP o | o <- orders, not (S.member (ordId o) inProgressIds)]
        , pCouriers = [toCourierP c | c <- couriers, couStatus c /= Offline]
        , pConfig = cfg
        }

duplicates :: Ord a => [a] -> [a]
duplicates xs = [x | (x, k) <- M.toList (M.fromListWith (+) [(x, 1 :: Int) | x <- xs]), k > 1]
