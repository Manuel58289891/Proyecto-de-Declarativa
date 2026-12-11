import { useState } from 'react'
import type { CSSProperties } from 'react'
import type {
  EditorTab,
  GeneratorOptions,
  OptimizeRequest,
  RequestSummary,
  ScenarioInfo,
} from '../lib/types'
import type { PresetScenario } from '../lib/presets'
import { PRESETS } from '../lib/presets'
import { fmtInteger, plural } from '../lib/format'
import { Icon } from './Icon'

interface ScenarioPanelProps {
  scenario: ScenarioInfo
  request: OptimizeRequest
  requestText: string
  jsonError: string | null
  summary: RequestSummary
  editorTab: EditorTab
  selectedPresetKey: string | null
  onEditorTabChange: (tab: EditorTab) => void
  onSelectPreset: (preset: PresetScenario) => void
  onGenerate: (options: GeneratorOptions) => void
  onRequestTextChange: (text: string) => void
  onFormatJson: () => void
  onCopyJson: () => void
  onDownloadJson: () => void
  onResetJson: () => void
}

const DEFAULT_OPTIONS: GeneratorOptions = {
  seed: 42,
  restaurants: 4,
  couriers: 3,
  orders: 8,
  timeLimitMs: 2000,
  area: 'ciudad',
  variedVehicles: true,
  variedPriorities: true,
  coldChain: true,
  includeInProgress: false,
  serviceMinutes: 0,
}

const tabs: Array<{ id: EditorTab; label: string; icon: 'layers' | 'beaker' | 'code' }> = [
  { id: 'presets', label: 'Escenarios', icon: 'layers' },
  { id: 'generator', label: 'Generador', icon: 'beaker' },
  { id: 'json', label: 'JSON', icon: 'code' },
]

export function ScenarioPanel({
  scenario,
  request,
  requestText,
  jsonError,
  summary,
  editorTab,
  selectedPresetKey,
  onEditorTabChange,
  onSelectPreset,
  onGenerate,
  onRequestTextChange,
  onFormatJson,
  onCopyJson,
  onDownloadJson,
  onResetJson,
}: ScenarioPanelProps) {
  const [options, setOptions] = useState<GeneratorOptions>(DEFAULT_OPTIONS)

  const updateOption = <Key extends keyof GeneratorOptions>(
    key: Key,
    value: GeneratorOptions[Key],
  ) => {
    setOptions((current) => ({ ...current, [key]: value }))
  }

  return (
    <section className="panel scenario-panel">
      <div className="panel-heading">
        <div>
          <span className="step-eyebrow">Paso 1</span>
          <h2>Escenario de prueba</h2>
        </div>
        <span className="panel-counter">
          {summary.couriers}M · {summary.orders}P
        </span>
      </div>

      <div className="scenario-current">
        <div className="scenario-current-top">
          <span className={`source-badge source-${scenario.kind}`}>
            {scenario.kind === 'preset'
              ? 'Escenario del motor'
              : scenario.kind === 'generated'
                ? 'Simulación local'
                : 'JSON propio'}
          </span>
          {scenario.tag && <span className="scenario-tag">{scenario.tag}</span>}
        </div>
        <strong>{scenario.title}</strong>
        <p>{scenario.goal}</p>
      </div>

      <div className="segmented-tabs" role="tablist" aria-label="Origen del escenario">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={editorTab === tab.id}
            className={`segment ${editorTab === tab.id ? 'is-active' : ''}`}
            onClick={() => onEditorTabChange(tab.id)}
          >
            <Icon name={tab.icon} size={15} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="tab-body">
        {editorTab === 'presets' && (
          <div className="preset-list">
            {PRESETS.map((preset) => {
              const selected = selectedPresetKey === preset.key
              return (
                <button
                  key={preset.key}
                  type="button"
                  className={`preset-item ${selected ? 'is-selected' : ''}`}
                  style={{ '--preset-accent': preset.accent } as CSSProperties}
                  onClick={() => onSelectPreset(preset)}
                  aria-pressed={selected}
                >
                  <span className="preset-accent" />
                  <span className="preset-copy">
                    <span className="preset-title">{preset.title}</span>
                    <span className="preset-goal">{preset.goal}</span>
                  </span>
                  <span className="preset-numbers">
                    <span>{preset.request.couriers.length}M</span>
                    <span>{preset.request.orders.length}P</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {editorTab === 'generator' && (
          <div className="generator">
            <p className="hint-block">
              Crea una ciudad sintética y envíala al motor. Todo se genera en el navegador
              con una semilla reproducible.
            </p>

            <div className="field-row field-row-seed">
              <NumberField
                label="Semilla"
                value={options.seed}
                min={1}
                max={999999}
                onChange={(value) => updateOption('seed', value)}
              />
              <button
                type="button"
                className="button button-quiet icon-only"
                title="Semilla aleatoria"
                onClick={() =>
                  updateOption('seed', Math.floor(Math.random() * 900000) + 1000)
                }
              >
                <Icon name="dice" size={18} />
              </button>
              <NumberField
                label="Límite (ms)"
                value={options.timeLimitMs}
                min={200}
                max={15000}
                step={500}
                onChange={(value) => updateOption('timeLimitMs', value)}
              />
            </div>

            <div className="field-grid">
              <NumberField
                label="Restaurantes"
                value={options.restaurants}
                min={1}
                max={10}
                onChange={(value) => updateOption('restaurants', value)}
              />
              <NumberField
                label="Mensajeros"
                value={options.couriers}
                min={1}
                max={12}
                onChange={(value) => updateOption('couriers', value)}
              />
              <NumberField
                label="Pedidos"
                value={options.orders}
                min={1}
                max={18}
                onChange={(value) => updateOption('orders', value)}
              />
            </div>

            <label className="field">
              <span className="field-label">Zona de la ciudad</span>
              <select
                className="field-input"
                value={options.area}
                onChange={(event) =>
                  updateOption('area', event.target.value as GeneratorOptions['area'])
                }
              >
                <option value="centro">Centro compacto</option>
                <option value="ciudad">Ciudad 12 × 12 km</option>
                <option value="amplia">Área metropolitana</option>
              </select>
            </label>

            <div className="toggle-list">
              <Toggle
                label="Flota variada"
                description="Bici, moto y coche"
                checked={options.variedVehicles}
                onChange={(value) => updateOption('variedVehicles', value)}
              />
              <Toggle
                label="Prioridades variables"
                description="Mezcla 1, 2 y 3"
                checked={options.variedPriorities}
                onChange={(value) => updateOption('variedPriorities', value)}
              />
              <Toggle
                label="Cadena de frío"
                description="Pedidos que exigen refrigerado"
                checked={options.coldChain}
                onChange={(value) => updateOption('coldChain', value)}
              />
              <Toggle
                label="Pedidos en curso"
                description="Fija carga a mensajeros ocupados"
                checked={options.includeInProgress}
                onChange={(value) => updateOption('includeInProgress', value)}
              />
            </div>

            <NumberField
              label="Servicio por parada (min)"
              value={options.serviceMinutes}
              min={0}
              max={15}
              onChange={(value) => updateOption('serviceMinutes', value)}
            />

            <button
              type="button"
              className="button button-generate"
              onClick={() => onGenerate(options)}
            >
              <Icon name="sparkles" size={16} />
              Generar y cargar escenario
            </button>
            <p className="micro-copy">
              {fmtInteger(options.couriers)} mensajeros para {fmtInteger(options.orders)} pedidos ·
              semilla {options.seed}
            </p>
          </div>
        )}

        {editorTab === 'json' && (
          <div className="json-editor">
            <div className="json-toolbar">
              <span className={`json-status ${jsonError ? 'is-invalid' : 'is-valid'}`}>
                <Icon name={jsonError ? 'alert' : 'check'} size={13} />
                {jsonError ? 'JSON inválido' : 'JSON válido'}
              </span>
              <div className="json-toolbar-actions">
                <button
                  type="button"
                  className="icon-text-button"
                  onClick={onFormatJson}
                  title="Formatear JSON"
                >
                  <Icon name="code" size={14} />
                  Formatear
                </button>
                <button
                  type="button"
                  className="icon-text-button"
                  onClick={onCopyJson}
                  title="Copiar petición"
                >
                  <Icon name="copy" size={14} />
                </button>
                <button
                  type="button"
                  className="icon-text-button"
                  onClick={onDownloadJson}
                  title="Descargar petición"
                >
                  <Icon name="download" size={14} />
                </button>
              </div>
            </div>

            <textarea
              className={`code-editor ${jsonError ? 'has-error' : ''}`}
              value={requestText}
              onChange={(event) => onRequestTextChange(event.target.value)}
              spellCheck={false}
              aria-label="Petición JSON para el motor"
            />

            {jsonError && <p className="field-error">{jsonError}</p>}

            <div className="json-footer">
              <span>
                {plural(request.locations?.length ?? 0, 'ubicación', 'ubicaciones')} ·{' '}
                {plural(request.orders?.length ?? 0, 'pedido', 'pedidos')} · matriz{' '}
                {summary.matrixSize}×{summary.matrixSize}
              </span>
              <button type="button" className="icon-text-button" onClick={onResetJson}>
                <Icon name="undo" size={14} />
                Restaurar
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="scenario-facts">
        <Fact icon="map" value={summary.locations} label="ubicaciones" />
        <Fact icon="truck" value={summary.couriers} label="mensajeros" />
        <Fact icon="package" value={summary.orders} label="pedidos" />
        <Fact icon="timer" value={`${summary.timeLimitMs} ms`} label="límite" />
      </div>
    </section>
  )
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        className="field-input"
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)))
        }}
      />
    </label>
  )
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="toggle">
      <span className="toggle-copy">
        <strong>{label}</strong>
        <span>{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  )
}

function Fact({
  icon,
  value,
  label,
}: {
  icon: 'map' | 'truck' | 'package' | 'timer'
  value: number | string
  label: string
}) {
  return (
    <div className="scenario-fact">
      <Icon name={icon} size={15} />
      <span>
        <strong>{value}</strong>
        <small>{label}</small>
      </span>
    </div>
  )
}
