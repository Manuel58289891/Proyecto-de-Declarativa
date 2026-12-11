{-# LANGUAGE OverloadedStrings #-}

-- | Simulation & Evaluation Engine (sección 11 de la propuesta).
--
-- Genera escenarios de prueba reproducibles (con semilla) en una ciudad
-- ficticia de 12 x 12 km. Las matrices de tiempos y distancias se calculan
-- aquí, como lo haría el backend, y el motor las recibe igual que en
-- producción.
module Traelo.Simulation
  ( Scenario (..)
  , scenarios
  , advanceRequest
  ) where

import Control.Monad (forM)
import Control.Monad.State.Strict (State, evalState, state)
import qualified Data.Array as A
import qualified Data.Map.Strict as M
import qualified Data.Set as S
import Data.Text (Text)
import System.Random (StdGen, mkStdGen, randomR)
import Traelo.Assignment (Solution (..))
import Traelo.Format (fmt1, showT)
import Traelo.Problem
import Traelo.Route
import Traelo.Types

data Scenario = Scenario
  { scKey      :: Text
  , scTitle    :: Text
  , scGoal     :: Text
  , scRequest  :: Request
  , scFollowUp :: Maybe (Minutes, [Order])  -- ^ pedidos que llegan más tarde
  }

------------------------------------------------------------------------
-- Generación aleatoria pura (mónada State sobre el generador)

type Gen = State StdGen

uniform :: (Double, Double) -> Gen Double
uniform r = state (randomR r)

uniformInt :: (Int, Int) -> Gen Int
uniformInt r = state (randomR r)

choose :: [a] -> Gen a
choose xs = (xs !!) <$> uniformInt (0, length xs - 1)

data Place = Place
  { plId   :: LocationId
  , plKind :: Text
  , plX    :: Double
  , plY    :: Double
  }

type Area = ((Double, Double), (Double, Double))

placeIn :: LocationId -> Text -> Area -> Gen Place
placeIn i k ((x0, x1), (y0, y1)) = Place i k <$> uniform (x0, x1) <*> uniform (y0, y1)

city, center :: Area
city = ((0, 12), (0, 12))
center = ((4.5, 7.5), (4.5, 7.5))

-- | Distancia por calle aproximada: línea recta * 1.3.
roadKm :: Place -> Place -> Double
roadKm a b = 1.3 * sqrt (sq (plX a - plX b) + sq (plY a - plY b))
  where
    sq x = x * x

speedKmh :: Double
speedKmh = 25

round1 :: Double -> Double
round1 x = fromIntegral (round (x * 10) :: Integer) / 10

buildRequest :: Int -> [Place] -> [Courier] -> [Order] -> Request
buildRequest limit places cs os =
  Request
    { reqLocations =
        [Location (plId pl) (Just (label pl)) (Just (plKind pl)) Nothing Nothing | pl <- places]
    , reqTimeMatrix = [[round1 (roadKm a b / speedKmh * 60) | b <- places] | a <- places]
    , reqDistanceMatrix =
        [[fromIntegral (round (roadKm a b * 1000) :: Integer) | b <- places] | a <- places]
    , reqCouriers = cs
    , reqOrders = os
    , reqConfig = defaultConfig {cfgTimeLimitMs = limit}
    }
  where
    label pl = plKind pl <> " (" <> fmt1 (plX pl) <> " km, " <> fmt1 (plY pl) <> " km)"

data Vehicle = Vehicle
  { vhOrders :: Int
  , vhKg     :: Double
  , vhL      :: Double
  , vhCaps   :: [Text]
  }

moto, bici, carro :: Vehicle
moto = Vehicle 3 15 45 []
bici = Vehicle 1 5 15 []
carro = Vehicle 5 60 200 ["refrigerado"]

genCourier :: Int -> Vehicle -> Area -> Gen (Place, Courier)
genCourier i v area = do
  pl <- placeIn ("pos-m" <> showT i) "posicion-mensajero" area
  pure
    ( pl
    , Courier
        { couId = "m" <> showT i
        , couLocation = plId pl
        , couStatus = Available
        , couAvailableAt = 0
        , couMaxOrders = vhOrders v
        , couMaxWeightKg = vhKg v
        , couMaxVolumeL = vhL v
        , couCapabilities = vhCaps v
        , couInProgress = []
        }
    )

data OrderSpec = OrderSpec
  { spWeight       :: (Double, Double)
  , spVolume       :: (Double, Double)
  , spReady        :: (Double, Double)
  , spPriority     :: Gen Int
  , spSlack        :: Int -> (Double, Double)  -- ^ margen hasta el tiempo máximo, según prioridad
  , spRequirements :: Gen [Text]
  }

normalSpec :: OrderSpec
normalSpec = OrderSpec (0.5, 4) (1, 10) (0, 15) (pure 1) (const (25, 45)) (pure [])

genOrder :: Int -> [Place] -> Area -> OrderSpec -> Gen (Place, Order)
genOrder i rests clientArea sp = do
  r <- choose rests
  cl <- placeIn ("cli-" <> showT i) "cliente" clientArea
  w <- uniform (spWeight sp)
  v <- uniform (spVolume sp)
  ready <- fromIntegral . (round :: Double -> Integer) <$> uniform (spReady sp)
  prio <- spPriority sp
  slack <- fromIntegral . (round :: Double -> Integer) <$> uniform (spSlack sp prio)
  reqs <- spRequirements sp
  pure
    ( cl
    , Order
        { ordId = "p" <> showT i
        , ordPickup = plId r
        , ordDropoff = plId cl
        , ordWeightKg = round1 w
        , ordVolumeL = round1 v
        , ordPriority = prio
        , ordReadyAt = ready
        , ordDeadline = Just (ready + slack)
        , ordRequirements = reqs
        , ordProducts = []
        }
    )

restaurants :: Int -> Area -> Gen [Place]
restaurants k area = forM [1 .. k] $ \i -> placeIn ("rest-" <> showT i) "establecimiento" area

type Built = ([Place], [Courier], [Order], Maybe (Minutes, [Order]))

assemble :: [Place] -> [(Place, Courier)] -> [(Place, Order)] -> Built
assemble rs cs os = (rs ++ map fst cs ++ map fst os, map snd cs, map snd os, Nothing)

------------------------------------------------------------------------
-- Escenarios de evaluación (tabla de la sección 11)

scenarios :: Int -> Int -> [Scenario]
scenarios seed limit =
  zipWith
    (\k (key, title, goal, gen) -> build (seed * 100 + k) key title goal gen)
    [1 ..]
    [ ( "mas-mensajeros"
      , "Más mensajeros que pedidos"
      , "Seleccionar los mensajeros más adecuados"
      , do
          rs <- restaurants 4 city
          cs <- forM [1 .. 8] $ \i -> genCourier i moto city
          os <- forM [1 .. 4] $ \i -> genOrder i rs city normalSpec
          pure (assemble rs cs os)
      )
    , ( "mas-pedidos"
      , "Más pedidos que mensajeros"
      , "Aprovechar la capacidad operativa"
      , do
          rs <- restaurants 4 city
          cs <- forM [1 .. 3] $ \i -> genCourier i moto city
          os <- forM [1 .. 9] $ \i -> genOrder i rs city normalSpec
          pure (assemble rs cs os)
      )
    , ( "cercanos"
      , "Pedidos cercanos"
      , "Evaluar agrupación y optimización"
      , do
          rs <- restaurants 3 center
          cs <- forM [1 .. 4] $ \i -> genCourier i moto city
          os <- forM [1 .. 8] $ \i -> genOrder i rs ((4, 8), (4, 8)) normalSpec
          pure (assemble rs cs os)
      )
    , ( "alejados"
      , "Pedidos alejados"
      , "Evitar asignaciones poco eficientes"
      , do
          rs <- restaurants 4 city
          let corners =
                [ ((0, 1.5), (0, 1.5))
                , ((10.5, 12), (0, 1.5))
                , ((0, 1.5), (10.5, 12))
                , ((10.5, 12), (10.5, 12))
                ]
          cs <- forM (zip [1 ..] corners) $ \(i, a) -> genCourier i moto a
          os <- forM [1 .. 6] $ \i -> genOrder i rs city normalSpec
          pure (assemble rs cs os)
      )
    , ( "capacidades"
      , "Capacidades diferentes"
      , "Evaluar restricciones de transporte"
      , do
          rs <- restaurants 4 city
          cs <- forM (zip [1 ..] [bici, moto, moto, carro]) $ \(i, v) -> genCourier i v city
          let spec =
                normalSpec
                  { spWeight = (0.5, 20)
                  , spVolume = (2, 40)
                  , spRequirements = do
                      x <- uniform (0, 1)
                      pure ["refrigerado" | x < 0.25]
                  }
          os <- forM [1 .. 7] $ \i -> genOrder i rs city spec
          pure (assemble rs cs os)
      )
    , ( "prioridades"
      , "Prioridades diferentes"
      , "Respetar tiempos de entrega"
      , do
          rs <- restaurants 4 city
          cs <- forM [1 .. 3] $ \i -> genCourier i moto city
          let spec =
                normalSpec
                  { spPriority = choose [1, 1, 2, 3]
                  , spSlack = \prio -> case prio of
                      3 -> (15, 22)
                      2 -> (25, 32)
                      _ -> (40, 55)
                  }
          os <- forM [1 .. 7] $ \i -> genOrder i rs city spec
          pure (assemble rs cs os)
      )
    , ( "nuevos-pedidos"
      , "Nuevos pedidos"
      , "Recalcular asignaciones y recorridos"
      , do
          rs <- restaurants 4 city
          cs <- forM [1 .. 3] $ \i -> genCourier i moto city
          os <- forM [1 .. 5] $ \i -> genOrder i rs city normalSpec
          later <- forM [6 .. 8] $ \i -> genOrder i rs city normalSpec {spReady = (12, 25)}
          let (pls, cs', os', _) = assemble rs cs os
          pure (pls ++ map fst later, cs', os', Just (12, map snd later))
      )
    ]
  where
    build s key title goal gen =
      let (places, cs, os, follow) = evalState gen (mkStdGen s)
       in Scenario key title goal (buildRequest limit places cs os) follow

------------------------------------------------------------------------
-- Avance del tiempo (escenario "nuevos pedidos")

-- | Construye la petición que el backend enviaría @t@ minutos después,
-- partiendo de la solución aplicada: lo entregado desaparece, lo recogido
-- pasa a "picked_up", lo asignado sin recoger queda "accepted" (fijo), lo
-- no asignado sigue pendiente y se agregan los pedidos nuevos. Un mensajero
-- en camino se considera ya en su próxima parada, a la hora de llegada.
advanceRequest :: Minutes -> [Order] -> Problem -> Solution -> Request -> Request
advanceRequest t newOrders p sol req =
  req
    { reqCouriers = map update (reqCouriers req)
    , reqOrders = [shift o | o <- reqOrders req, not (S.member (ordId o) delivered)] ++ map shift newOrders
    }
  where
    routes = solRoutes sol
    split r = span (\v -> vDeparture v <= t + 1e-9) (rVisits r)
    doneVisits = [v | r <- M.elems routes, v <- fst (split r)]
    delivered = S.fromList [oId (vOrder v) | v <- doneVisits, vKind v == DropoffStop]
    picked = S.fromList [oId (vOrder v) | v <- doneVisits, vKind v == PickupStop]

    shift o =
      o
        { ordReadyAt = max 0 (ordReadyAt o - t)
        , ordDeadline = subtract t <$> ordDeadline o
        }

    name i = pLocIds p A.! i

    update c = case M.lookup (couId c) routes of
      Nothing -> c {couAvailableAt = max 0 (couAvailableAt c - t)}
      Just r ->
        let (done, pending) = split r
            courier = rCourier r
            prevDeparture = if null done then cAvail courier else vDeparture (last done)
            (loc, avail) = case pending of
              (v : _) | t >= prevDeparture -> (name (vLoc v), max 0 (vArrival v - t))
              _ ->
                ( if null done then couLocation c else name (vLoc (last done))
                , max 0 (prevDeparture - t)
                )
            carried0 = S.fromList (map oId (cCarried courier))
            stage o
              | S.member (oId o) picked || S.member (oId o) carried0 = PickedUp
              | otherwise = Accepted
         in c
              { couLocation = loc
              , couAvailableAt = avail
              , couInProgress =
                  [ InProgress (oId o) (stage o)
                  | o <- routeAllOrders r
                  , not (S.member (oId o) delivered)
                  ]
              }
