{-# LANGUAGE DeriveAnyClass #-}
{-# LANGUAGE DeriveGeneric #-}

-- | Representación interna ya validada del problema.
--
-- Las ubicaciones se convierten en índices enteros para consultar las
-- matrices de tiempos y distancias en tiempo constante.
module Traelo.Problem
  ( OrderP (..)
  , CourierP (..)
  , Problem (..)
  ) where

import Control.DeepSeq (NFData)
import Data.Array (Array)
import Data.Array.Unboxed (UArray)
import qualified Data.Set as S
import Data.Text (Text)
import GHC.Generics (Generic)
import Traelo.Types

data OrderP = OrderP
  { oId       :: !OrderId
  , oPick     :: !Int
  , oDrop     :: !Int
  , oWeight   :: !Double
  , oVolume   :: !Double
  , oPriority :: !Int
  , oReady    :: !Minutes
  , oDeadline :: !(Maybe Minutes)
  , oReqs     :: !(S.Set Text)
  , oRaw      :: !Order
  }
  deriving (Show, Generic, NFData)

-- | Dos pedidos son el mismo si tienen el mismo identificador.
instance Eq OrderP where
  a == b = oId a == oId b

data CourierP = CourierP
  { cId        :: !CourierId
  , cStart     :: !Int
  , cAvail     :: !Minutes
  , cStatus    :: !CourierStatus
  , cMaxOrders :: !Int
  , cMaxW      :: !Double
  , cMaxV      :: !Double
  , cCaps      :: !(S.Set Text)
  , cAccepted  :: ![OrderP]  -- ^ en curso, aún por recoger (fijos)
  , cCarried   :: ![OrderP]  -- ^ en curso, ya recogidos (fijos)
  , cRaw       :: !Courier
  }
  deriving (Show, Generic, NFData)

data Problem = Problem
  { pLocIds   :: Array Int LocationId
  , pTime     :: UArray (Int, Int) Double
  , pDist     :: UArray (Int, Int) Double
  , pOrders   :: [OrderP]    -- ^ pedidos pendientes (nuevos), en orden de llegada
  , pCouriers :: [CourierP]  -- ^ mensajeros no offline
  , pConfig   :: Config
  }
