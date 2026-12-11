{-# LANGUAGE OverloadedStrings #-}

-- | Simulador CLI: genera los escenarios de la propuesta y compara
-- Traelo Intelligence con las tres estrategias tradicionales.
module Main (main) where

import Control.DeepSeq (force)
import Control.Exception (evaluate)
import Control.Monad (forM, forM_, when)
import qualified Data.Aeson.Encode.Pretty as AP
import qualified Data.ByteString.Lazy as BL
import qualified Data.Map.Strict as M
import Data.Text (Text)
import qualified Data.Text as T
import qualified Data.Text.IO as TIO
import GHC.Clock (getMonotonicTime)
import System.Directory (createDirectoryIfMissing)
import System.Environment (getArgs)
import System.Exit (exitFailure)
import System.FilePath ((</>))
import System.IO (hPutStrLn, hSetEncoding, stderr, stdout, utf8)
import Text.Read (readMaybe)
import qualified Data.Array as A
import Traelo.Assignment (Solution (..))
import Traelo.Baselines
import Traelo.Engine
import Traelo.Format
import Traelo.Metrics
import Traelo.Problem
import Traelo.Route
import Traelo.Simulation
import Traelo.Types
import Traelo.Validation (validate)

data Opts = Opts
  { optScenario :: Maybe String
  , optSeed     :: Int
  , optLimit    :: Int
  , optExport   :: Maybe FilePath
  , optDetail   :: Bool
  , optHelp     :: Bool
  }

defaultOpts :: Opts
defaultOpts = Opts Nothing 42 2000 Nothing False False

usage :: String
usage =
  unlines
    [ "Uso: traelo-sim [opciones]"
    , ""
    , "  --scenario NOMBRE   ejecuta solo un escenario (por defecto: todos)"
    , "                      mas-mensajeros | mas-pedidos | cercanos | alejados |"
    , "                      capacidades | prioridades | nuevos-pedidos"
    , "  --seed N            semilla de generación (por defecto 42)"
    , "  --time-limit MS     límite del Branch & Bound en ms (por defecto 2000)"
    , "  --export DIR        guarda el JSON de entrada de cada escenario en DIR"
    , "  --detail            muestra las rutas calculadas por cada estrategia"
    , "  --help              muestra esta ayuda"
    ]

parseArgs :: [String] -> Opts -> Either String Opts
parseArgs [] o = Right o
parseArgs ("--scenario" : v : r) o = parseArgs r o {optScenario = Just v}
parseArgs ("--seed" : v : r) o = maybe (Left ("Semilla inválida: " <> v)) (\n -> parseArgs r o {optSeed = n}) (readMaybe v)
parseArgs ("--time-limit" : v : r) o = case readMaybe v of
  Just n | n > 0 -> parseArgs r o {optLimit = n}
  _ -> Left ("Límite inválido: " <> v)
parseArgs ("--export" : v : r) o = parseArgs r o {optExport = Just v}
parseArgs ("--detail" : r) o = parseArgs r o {optDetail = True}
parseArgs ("--help" : r) o = parseArgs r o {optHelp = True}
parseArgs ("-h" : r) o = parseArgs r o {optHelp = True}
parseArgs (x : _) _ = Left ("Argumento no reconocido: " <> x)

main :: IO ()
main = do
  hSetEncoding stdout utf8
  args <- getArgs
  case parseArgs args defaultOpts of
    Left err -> hPutStrLn stderr err >> putStr usage >> exitFailure
    Right opts
      | optHelp opts -> putStr usage
      | otherwise -> run opts

------------------------------------------------------------------------

data Engine' = Traditional Strategy | Intelligent

engineName :: Engine' -> Text
engineName (Traditional s) = strategyName s
engineName Intelligent = "Traelo Intelligence"

engines :: [Engine']
engines = map Traditional [minBound .. maxBound] ++ [Intelligent]

data Row = Row
  { rowName    :: Text
  , rowMetrics :: Metrics
  , rowMs      :: Double
  , rowNote    :: Text
  }

data Summary = Summary
  { sumKey       :: Text
  , sumBestTrad  :: Row
  , sumOptimizer :: Row
  }

run :: Opts -> IO ()
run opts = do
  let all' = scenarios (optSeed opts) (optLimit opts)
      selected = case optScenario opts of
        Nothing -> all'
        Just k -> filter ((== T.pack k) . scKey) all'
  when (null selected) $ do
    hPutStrLn stderr ("Escenario desconocido. Opciones: " <> T.unpack (T.intercalate ", " (map scKey all')))
    exitFailure
  TIO.putStrLn "Traelo Intelligence — Simulador de evaluación"
  TIO.putStrLn ("Semilla " <> showT (optSeed opts) <> " | límite B&B " <> showT (optLimit opts) <> " ms")
  summaries <- forM (zip [1 :: Int ..] selected) (runScenario opts)
  printSummary (concat summaries)

runScenario :: Opts -> (Int, Scenario) -> IO [Summary]
runScenario opts (n, sc) = do
  let req = scRequest sc
  TIO.putStrLn ""
  TIO.putStrLn (T.replicate 100 "=")
  TIO.putStrLn ("Escenario " <> showT n <> ": " <> scTitle sc <> "  [" <> scKey sc <> "]")
  TIO.putStrLn ("Objetivo: " <> scGoal sc)
  TIO.putStrLn
    ( showT (length (reqCouriers req)) <> " mensajeros, "
        <> showT (length (reqOrders req)) <> " pedidos, "
        <> showT (length (reqLocations req)) <> " ubicaciones"
    )
  case optExport opts of
    Nothing -> pure ()
    Just dir -> do
      createDirectoryIfMissing True dir
      let file = dir </> (T.unpack (scKey sc) <> ".json")
      BL.writeFile file (AP.encodePretty req)
      TIO.putStrLn ("JSON de entrada guardado en " <> T.pack file)

  phase1 <- forM engines $ \e -> runEngine e req
  printTable "" (map third phase1)
  when (optDetail opts) $ mapM_ (\(e, (p, s, _)) -> printRoutes (engineName e) p s) (zip engines phase1)
  let summary1 = summarize (scKey sc) (map third phase1)

  case scFollowUp sc of
    Nothing -> pure [summary1]
    Just (t, newOrders) -> do
      TIO.putStrLn ""
      TIO.putStrLn
        ( "Fase 2: en el minuto " <> fmt1 t <> " llegan " <> showT (length newOrders)
            <> " pedidos nuevos; cada estrategia recalcula desde su propio estado"
        )
      phase2 <- forM (zip engines phase1) $ \(e, (p, s, _)) ->
        runEngine e (advanceRequest t newOrders p s req)
      printTable "(tiempos relativos al minuto de la fase 2)" (map third phase2)
      when (optDetail opts) $ mapM_ (\(e, (p, s, _)) -> printRoutes (engineName e) p s) (zip engines phase2)
      pure [summary1, summarize (scKey sc <> " (fase 2)") (map third phase2)]
  where
    third (_, _, x) = x

runEngine :: Engine' -> Request -> IO (Problem, Solution, Row)
runEngine e req = do
  p <- case validate req of
    Left errs -> fail (T.unpack (T.unlines errs))
    Right p -> pure p
  case e of
    Traditional s -> do
      t0 <- getMonotonicTime
      sol <- maybe (fail "estrategia sin solución") (evaluate . force) (runBaseline s p)
      t1 <- getMonotonicTime
      pure (p, sol, Row (engineName e) (computeMetrics p sol) ((t1 - t0) * 1000) "")
    Intelligent -> do
      result <- optimizeProblem p
      out <- either (fail . T.unpack . T.unlines) pure result
      let note =
            (if outProvenOptimal out then "óptimo demostrado" else "límite de tiempo alcanzado")
              <> ", " <> showT (outNodes out) <> " nodos, "
              <> showT (outImprovements out) <> " mejoras"
      pure (p, outSolution out, Row (engineName e) (computeMetrics p (outSolution out)) (outElapsedMs out) note)

summarize :: Text -> [Row] -> Summary
summarize key rows = Summary key bestTrad (last rows)
  where
    traditional = init rows
    bestTrad = foldr1 (\a b -> if mCost (rowMetrics a) <= mCost (rowMetrics b) then a else b) traditional

------------------------------------------------------------------------
-- Impresión

padR, padL :: Int -> Text -> Text
padR k t = t <> T.replicate (k - T.length t) " "
padL k t = T.replicate (k - T.length t) " " <> t

printTable :: Text -> [Row] -> IO ()
printTable note rows = do
  TIO.putStrLn ""
  when (not (T.null note)) $ TIO.putStrLn note
  TIO.putStrLn header
  TIO.putStrLn (T.replicate (T.length header) "-")
  forM_ rows $ \r -> do
    let m = rowMetrics r
    TIO.putStrLn $
      padR 20 (rowName r)
        <> padL 10 (showT (mServed m) <> "/" <> showT (mTotal m))
        <> padL 14 (fmt1 (mAvgDelivery m))
        <> padL 13 (fmt1 (mMaxDelivery m))
        <> padL 11 (fmt2 (mDistanceKm m))
        <> padL 9 (showT (mLate m))
        <> padL 10 (fmt1 (mLateness m))
        <> padL 11 (fmt2 (mLoadStdDev m))
        <> padL 9 (T.pack (show (round (mUtilization m * 100) :: Int)) <> "%")
        <> padL 11 (fmt1 (mCost m))
        <> padL 11 (fmt1 (rowMs r))
  forM_ rows $ \r ->
    when (not (T.null (rowNote r))) $ TIO.putStrLn ("  → " <> rowName r <> ": " <> rowNote r)
  case rows of
    [] -> pure ()
    _ -> do
      let s = summarize "" rows
          trad = rowMetrics (sumBestTrad s)
          optm = rowMetrics (sumOptimizer s)
      TIO.putStrLn
        ( "  → Frente a la mejor estrategia tradicional (" <> rowName (sumBestTrad s) <> "): entrega promedio "
            <> pct (mAvgDelivery optm) (mAvgDelivery trad) <> ", distancia "
            <> pct (mDistanceKm optm) (mDistanceKm trad) <> ", coste "
            <> pct (mCost optm) (mCost trad)
        )
  where
    header =
      padR 20 "Estrategia"
        <> padL 10 "Atendidos"
        <> padL 14 "Entrega prom"
        <> padL 13 "Entrega máx"
        <> padL 11 "Dist. km"
        <> padL 9 "Tardíos"
        <> padL 10 "Retraso"
        <> padL 11 "Desv.carga"
        <> padL 9 "Uso cap"
        <> padL 11 "Coste"
        <> padL 11 "Cálculo ms"

pct :: Double -> Double -> Text
pct new old
  | abs old < 1e-9 = "sin cambio"
  | otherwise =
      let d = (new - old) / old * 100
       in (if d > 0 then "+" else "") <> fmt1 d <> " %"

printRoutes :: Text -> Problem -> Solution -> IO ()
printRoutes name p sol = do
  TIO.putStrLn ("  Rutas de " <> name <> ":")
  forM_ (M.elems (solRoutes sol)) $ \r ->
    when (not (null (rVisits r))) $
      TIO.putStrLn $
        "    " <> cId (rCourier r) <> ": "
          <> T.intercalate " → " (map visit (rVisits r))
          <> "  | " <> fmt2 (rDistance r / 1000) <> " km, fin min " <> fmt1 (rFinish r)
  forM_ (solUnassigned sol) $ \o -> TIO.putStrLn ("    sin asignar: " <> oId o)
  where
    visit v =
      (if vKind v == PickupStop then "recoge " else "entrega ")
        <> oId (vOrder v) <> "@" <> (pLocIds p A.! vLoc v)
        <> " (" <> fmt1 (vArrival v) <> ")"

printSummary :: [Summary] -> IO ()
printSummary ss = do
  TIO.putStrLn ""
  TIO.putStrLn (T.replicate 100 "=")
  TIO.putStrLn "Resumen: Traelo Intelligence vs. mejor estrategia tradicional de cada escenario"
  TIO.putStrLn ""
  let header =
        padR 28 "Escenario"
          <> padR 14 "Mejor trad."
          <> padL 14 "Entrega trad"
          <> padL 13 "Entrega TI"
          <> padL 10 "Mejora"
          <> padL 12 "Coste trad"
          <> padL 11 "Coste TI"
          <> padL 10 "Mejora"
  TIO.putStrLn header
  TIO.putStrLn (T.replicate (T.length header) "-")
  forM_ ss $ \s -> do
    let t = rowMetrics (sumBestTrad s)
        o = rowMetrics (sumOptimizer s)
    TIO.putStrLn $
      padR 28 (sumKey s)
        <> padR 14 (rowName (sumBestTrad s))
        <> padL 14 (fmt1 (mAvgDelivery t))
        <> padL 13 (fmt1 (mAvgDelivery o))
        <> padL 10 (pct (mAvgDelivery o) (mAvgDelivery t))
        <> padL 12 (fmt1 (mCost t))
        <> padL 11 (fmt1 (mCost o))
        <> padL 10 (pct (mCost o) (mCost t))
