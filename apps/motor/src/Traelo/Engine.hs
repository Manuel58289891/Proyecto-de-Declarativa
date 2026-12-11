-- | Orquestación: validar → analizar → buscar con límite de tiempo.
--
-- La búsqueda ('searchAssignments') es pura; aquí, en IO, se consume su
-- flujo de eventos hasta que termina (óptimo demostrado) o hasta que se
-- agota @timeLimitMs@ (se devuelve la mejor solución encontrada).
module Traelo.Engine
  ( Outcome (..)
  , optimize
  , optimizeProblem
  , runSearch
  ) where

import Control.DeepSeq (force)
import Control.Exception (evaluate)
import Data.IORef
import Data.Maybe (isJust, mapMaybe)
import Data.Text (Text)
import GHC.Clock (getMonotonicTime)
import System.Timeout (timeout)
import Traelo.Assignment
import Traelo.Baselines (runBaseline)
import Traelo.Problem
import Traelo.Types
import Traelo.Validation

data Outcome = Outcome
  { outSolution      :: Solution
  , outProvenOptimal :: Bool    -- ^ la búsqueda terminó antes del límite
  , outNodes         :: Int
  , outImprovements  :: Int
  , outElapsedMs     :: Double
  }

optimize :: Request -> IO (Either [Text] (Problem, Outcome))
optimize req = case validate req of
  Left errs -> pure (Left errs)
  Right p -> fmap ((,) p) <$> optimizeProblem p

optimizeProblem :: Problem -> IO (Either [Text] Outcome)
optimizeProblem p = case searchAssignments p seeds of
  Left err -> pure (Left [err])
  Right (incumbent, events) -> Right <$> runSearch (cfgTimeLimitMs (pConfig p)) incumbent events
  where
    -- Las estrategias tradicionales son baratas y factibles: sirven de
    -- punto de partida para el Branch & Bound.
    seeds = mapMaybe (`runBaseline` p) [minBound .. maxBound]

data Progress = Progress !Solution !Int !Int

runSearch :: Int -> Solution -> [Event] -> IO Outcome
runSearch limitMs incumbent events = do
  ref <- newIORef (Progress incumbent 0 0)
  t0 <- getMonotonicTime
  completed <- timeout (limitMs * 1000) (consume ref events)
  t1 <- getMonotonicTime
  Progress best nodes improvements <- readIORef ref
  pure
    Outcome
      { outSolution = best
      , outProvenOptimal = isJust completed
      , outNodes = nodes
      , outImprovements = improvements
      , outElapsedMs = (t1 - t0) * 1000
      }
  where
    consume ref = go
      where
        go [] = pure ()
        go (Explored k : es) = do
          modifyIORef' ref (\(Progress s n i) -> Progress s (n + k) i)
          go es
        go (Improved s : es) = do
          s' <- evaluate (force s)
          modifyIORef' ref (\(Progress _ n i) -> Progress s' n (i + 1))
          go es
