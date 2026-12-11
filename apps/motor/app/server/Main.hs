{-# LANGUAGE OverloadedStrings #-}

-- | Servidor HTTP del motor. El backend de Tráelo (Node.js) envía la
-- situación actual y recibe la recomendación calculada.
--
--   GET  /health    → {"status":"ok"}
--   POST /optimize  → cuerpo: Request (JSON); respuesta: asignaciones y rutas
--
-- CORS: se aceptan peticiones de navegador desde localhost y 127.0.0.1
-- (cualquier puerto) y desde el origen indicado en @CORS_ORIGIN@.
module Main (main) where

import Data.Aeson (eitherDecode, object, (.=))
import qualified Data.Text as T
import qualified Data.Text.Lazy as TL
import Network.HTTP.Types.Status (status400, status422)
import System.Environment (lookupEnv)
import System.IO (BufferMode (..), hSetBuffering, hSetEncoding, stdout, utf8)
import Text.Read (readMaybe)
import Traelo.Engine (optimize)
import Traelo.Response (renderErrors, renderOutcome)
import Traelo.Types (Request)
import Web.Scotty

main :: IO ()
main = do
  hSetEncoding stdout utf8
  hSetBuffering stdout LineBuffering
  port <- maybe 8080 id . (>>= readMaybe) <$> lookupEnv "PORT"
  putStrLn ("Traelo Intelligence escuchando en http://localhost:" <> show port)
  extraOrigin <- fmap TL.pack <$> lookupEnv "CORS_ORIGIN"
  scotty port $ do
    options "/optimize" (cors extraOrigin)
    options "/health" (cors extraOrigin)

    get "/health" $ do
      cors extraOrigin
      json (object ["status" .= ("ok" :: T.Text), "service" .= ("traelo-intelligence" :: T.Text)])

    post "/optimize" $ do
      cors extraOrigin
      payload <- body
      case eitherDecode payload :: Either String Request of
        Left err -> do
          status status400
          json (renderErrors "JSON inválido" [T.pack err])
        Right req -> do
          result <- liftIO (optimize req)
          case result of
            Left errs -> do
              status status422
              json (renderErrors "Datos inválidos" errs)
            Right (problem, outcome) -> json (renderOutcome problem outcome)

-- | Cabeceras CORS, solo para los orígenes permitidos.
cors :: Maybe TL.Text -> ActionM ()
cors extraOrigin = do
  requested <- header "Origin"
  case requested of
    Just origin | allowed origin -> do
      setHeader "Access-Control-Allow-Origin" origin
      setHeader "Access-Control-Allow-Methods" "GET, POST, OPTIONS"
      setHeader "Access-Control-Allow-Headers" "Content-Type, Accept"
      setHeader "Vary" "Origin"
    _ -> pure ()
  where
    allowed o =
      Just o == extraOrigin
        || any (\host -> o == host || (host <> ":") `TL.isPrefixOf` o) ["http://localhost", "http://127.0.0.1"]
