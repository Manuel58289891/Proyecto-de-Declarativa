-- | Utilidades de formato para textos y JSON.
module Traelo.Format
  ( showT
  , fmt1
  , fmt2
  , round2
  ) where

import Data.Text (Text)
import qualified Data.Text as T
import Numeric (showFFloat)

showT :: Show a => a -> Text
showT = T.pack . show

fmt1 :: Double -> Text
fmt1 x = T.pack (showFFloat (Just 1) x "")

fmt2 :: Double -> Text
fmt2 x = T.pack (showFFloat (Just 2) x "")

round2 :: Double -> Double
round2 x = fromIntegral (round (x * 100) :: Integer) / 100
