{-# LANGUAGE DeriveAnyClass #-}
{-# LANGUAGE DeriveGeneric #-}
{-# LANGUAGE OverloadedStrings #-}

-- | Data & Domain Modeling (sección 5.1 de la propuesta).
--
-- Tipos de entrada del motor tal como llegan desde el backend de Tráelo
-- (contrato JSON). Todos los tiempos son minutos relativos al momento de la
-- petición (t = 0) y las distancias están en metros.
module Traelo.Types
  ( LocationId
  , OrderId
  , CourierId
  , Minutes
  , Meters
  , Location (..)
  , Order (..)
  , CourierStatus (..)
  , Stage (..)
  , InProgress (..)
  , Courier (..)
  , Config (..)
  , defaultConfig
  , Request (..)
  ) where

import Control.DeepSeq (NFData)
import Data.Aeson
import Data.Aeson.Types (Pair)
import Data.Text (Text)
import qualified Data.Text as T
import GHC.Generics (Generic)

type LocationId = Text
type OrderId = Text
type CourierId = Text
type Minutes = Double
type Meters = Double

-- | Ubicación: establecimiento, cliente o posición de un mensajero.
-- Su posición en la lista de ubicaciones es su índice en las matrices.
data Location = Location
  { locId   :: LocationId
  , locName :: Maybe Text
  , locKind :: Maybe Text
  , locLat  :: Maybe Double
  , locLon  :: Maybe Double
  }
  deriving (Show, Eq, Generic, NFData)

-- | Pedido: una recogida en un establecimiento y una entrega a un cliente.
data Order = Order
  { ordId           :: OrderId
  , ordPickup       :: LocationId     -- ^ establecimiento de recogida
  , ordDropoff      :: LocationId     -- ^ ubicación del cliente
  , ordWeightKg     :: Double
  , ordVolumeL      :: Double
  , ordPriority     :: Int            -- ^ 1 = normal; mayor = más importante
  , ordReadyAt      :: Minutes        -- ^ tiempo estimado de preparación
  , ordDeadline     :: Maybe Minutes  -- ^ tiempo máximo de entrega (restricción blanda)
  , ordRequirements :: [Text]         -- ^ restricciones particulares, p. ej. "refrigerado"
  , ordProducts     :: [Text]
  }
  deriving (Show, Eq, Generic, NFData)

data CourierStatus = Available | Busy | Offline
  deriving (Show, Eq, Generic, NFData)

-- | Etapa de un pedido que el mensajero ya tiene en curso.
data Stage = Accepted | PickedUp
  deriving (Show, Eq, Generic, NFData)

data InProgress = InProgress
  { ipOrderId :: OrderId
  , ipStage   :: Stage
  }
  deriving (Show, Eq, Generic, NFData)

data Courier = Courier
  { couId           :: CourierId
  , couLocation     :: LocationId
  , couStatus       :: CourierStatus
  , couAvailableAt  :: Minutes        -- ^ tiempo estimado en que queda disponible
  , couMaxOrders    :: Int            -- ^ pedidos que puede transportar a la vez
  , couMaxWeightKg  :: Double
  , couMaxVolumeL   :: Double
  , couCapabilities :: [Text]         -- ^ p. ej. "refrigerado"
  , couInProgress   :: [InProgress]   -- ^ pedidos ya asignados (fijos)
  }
  deriving (Show, Eq, Generic, NFData)

data Config = Config
  { cfgTimeLimitMs         :: Int     -- ^ límite de cómputo del Branch & Bound
  , cfgLatePenalty         :: Double  -- ^ penalización por minuto de retraso
  , cfgUnassignedPenalty   :: Double  -- ^ coste de dejar un pedido sin atender
  , cfgMaxOrdersPerCourier :: Maybe Int
  , cfgServiceMinutes      :: Minutes -- ^ minutos que toma cada recogida/entrega
  }
  deriving (Show, Eq, Generic, NFData)

defaultConfig :: Config
defaultConfig = Config
  { cfgTimeLimitMs = 2000
  , cfgLatePenalty = 10
  , cfgUnassignedPenalty = 1000
  , cfgMaxOrdersPerCourier = Nothing
  , cfgServiceMinutes = 0
  }

data Request = Request
  { reqLocations      :: [Location]
  , reqTimeMatrix     :: [[Minutes]]
  , reqDistanceMatrix :: [[Meters]]
  , reqCouriers       :: [Courier]
  , reqOrders         :: [Order]
  , reqConfig         :: Config
  }
  deriving (Show, Eq, Generic, NFData)

------------------------------------------------------------------------
-- JSON

opt :: ToJSON v => Key -> Maybe v -> [Pair]
opt k = maybe [] (\v -> [k .= v])

instance FromJSON Location where
  parseJSON = withObject "Location" $ \o ->
    Location
      <$> o .: "id"
      <*> o .:? "name"
      <*> o .:? "kind"
      <*> o .:? "lat"
      <*> o .:? "lon"

instance ToJSON Location where
  toJSON l =
    object $
      ("id" .= locId l)
        : opt "name" (locName l)
        ++ opt "kind" (locKind l)
        ++ opt "lat" (locLat l)
        ++ opt "lon" (locLon l)

instance FromJSON Order where
  parseJSON = withObject "Order" $ \o ->
    Order
      <$> o .: "id"
      <*> o .: "pickup"
      <*> o .: "dropoff"
      <*> o .:? "weightKg" .!= 0
      <*> o .:? "volumeL" .!= 0
      <*> o .:? "priority" .!= 1
      <*> o .:? "readyAt" .!= 0
      <*> o .:? "deadline"
      <*> o .:? "requirements" .!= []
      <*> o .:? "products" .!= []

instance ToJSON Order where
  toJSON x =
    object $
      [ "id" .= ordId x
      , "pickup" .= ordPickup x
      , "dropoff" .= ordDropoff x
      , "weightKg" .= ordWeightKg x
      , "volumeL" .= ordVolumeL x
      , "priority" .= ordPriority x
      , "readyAt" .= ordReadyAt x
      , "requirements" .= ordRequirements x
      , "products" .= ordProducts x
      ]
        ++ opt "deadline" (ordDeadline x)

instance FromJSON CourierStatus where
  parseJSON = withText "CourierStatus" $ \t -> case t of
    "available" -> pure Available
    "busy" -> pure Busy
    "offline" -> pure Offline
    _ -> fail ("estado de mensajero desconocido: " <> T.unpack t <> " (use available, busy u offline)")

instance ToJSON CourierStatus where
  toJSON Available = String "available"
  toJSON Busy = String "busy"
  toJSON Offline = String "offline"

instance FromJSON Stage where
  parseJSON = withText "Stage" $ \t -> case t of
    "accepted" -> pure Accepted
    "picked_up" -> pure PickedUp
    _ -> fail ("etapa desconocida: " <> T.unpack t <> " (use accepted o picked_up)")

instance ToJSON Stage where
  toJSON Accepted = String "accepted"
  toJSON PickedUp = String "picked_up"

instance FromJSON InProgress where
  parseJSON = withObject "InProgress" $ \o ->
    InProgress <$> o .: "orderId" <*> o .: "stage"

instance ToJSON InProgress where
  toJSON ip = object ["orderId" .= ipOrderId ip, "stage" .= ipStage ip]

instance FromJSON Courier where
  parseJSON = withObject "Courier" $ \o ->
    Courier
      <$> o .: "id"
      <*> o .: "location"
      <*> o .:? "status" .!= Available
      <*> o .:? "availableAt" .!= 0
      <*> o .: "maxOrders"
      <*> o .: "maxWeightKg"
      <*> o .: "maxVolumeL"
      <*> o .:? "capabilities" .!= []
      <*> o .:? "inProgress" .!= []

instance ToJSON Courier where
  toJSON c =
    object
      [ "id" .= couId c
      , "location" .= couLocation c
      , "status" .= couStatus c
      , "availableAt" .= couAvailableAt c
      , "maxOrders" .= couMaxOrders c
      , "maxWeightKg" .= couMaxWeightKg c
      , "maxVolumeL" .= couMaxVolumeL c
      , "capabilities" .= couCapabilities c
      , "inProgress" .= couInProgress c
      ]

instance FromJSON Config where
  parseJSON = withObject "Config" $ \o ->
    Config
      <$> o .:? "timeLimitMs" .!= cfgTimeLimitMs defaultConfig
      <*> o .:? "latePenaltyPerMinute" .!= cfgLatePenalty defaultConfig
      <*> o .:? "unassignedPenalty" .!= cfgUnassignedPenalty defaultConfig
      <*> o .:? "maxOrdersPerCourier"
      <*> o .:? "serviceMinutes" .!= cfgServiceMinutes defaultConfig

instance ToJSON Config where
  toJSON c =
    object $
      [ "timeLimitMs" .= cfgTimeLimitMs c
      , "latePenaltyPerMinute" .= cfgLatePenalty c
      , "unassignedPenalty" .= cfgUnassignedPenalty c
      , "serviceMinutes" .= cfgServiceMinutes c
      ]
        ++ opt "maxOrdersPerCourier" (cfgMaxOrdersPerCourier c)

instance FromJSON Request where
  parseJSON = withObject "Request" $ \o ->
    Request
      <$> o .: "locations"
      <*> o .: "timeMatrix"
      <*> o .: "distanceMatrix"
      <*> o .: "couriers"
      <*> o .: "orders"
      <*> o .:? "config" .!= defaultConfig

instance ToJSON Request where
  toJSON r =
    object
      [ "locations" .= reqLocations r
      , "timeMatrix" .= reqTimeMatrix r
      , "distanceMatrix" .= reqDistanceMatrix r
      , "couriers" .= reqCouriers r
      , "orders" .= reqOrders r
      , "config" .= reqConfig r
      ]
