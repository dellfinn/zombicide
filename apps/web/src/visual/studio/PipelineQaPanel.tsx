import { useEffect, useState } from 'react'
import styles from './DebugStudio.module.css'

export type PipelineGateStatus = 'PASS' | 'WARN' | 'FAIL'

export interface PipelineStageGate {
  readonly stage: string
  readonly name: string
  readonly status: PipelineGateStatus
  readonly summary: string
}

export interface PipelineColorSignatureCheck {
  readonly bucket: string
  readonly label: string
  readonly actualRatio: number
  readonly minRatio: number
  readonly maxRatio: number
  readonly status: PipelineGateStatus
}

export interface PipelineVisualLandmark {
  readonly id: string
  readonly label: string
  readonly critical: boolean
  readonly status: PipelineGateStatus
  readonly note: string
}

export interface PipelineIterationEntry {
  readonly iteration: number
  readonly exposure: number
  readonly compareUrl: string
  readonly frontRgbDistance: number
  readonly isoRgbDistance: number
  readonly histDistance?: number
  readonly signatureFailCount?: number
  readonly frontLumaDelta: number
  readonly frontSatDelta: number
  readonly paletteStatus: string
  readonly avgRgbDistance: number
}

export interface PipelineAnimationReport {
  readonly clip: string
  readonly isLoop: boolean
  readonly status: PipelineGateStatus
  readonly maxMotionDelta: number
  readonly meanMotionDelta: number
  readonly loopSeamDelta: number
  readonly groundingMinZ: number
  readonly groundingMaxZ: number
  readonly bboxExplosionRatio: number
  readonly issues: readonly string[]
  readonly warnings: readonly string[]
  readonly contactSheetUrl: string
  readonly frameCount: number
  readonly frameRange?: readonly [number, number]
}

export interface PipelineCharacterQaReport {
  readonly id: string
  readonly label: string
  readonly archetype: string
  readonly archetypeLabel: string
  readonly generatedAt: string
  readonly overallStatus: PipelineGateStatus
  readonly iterationsRun: number
  readonly iterationPolicy: { readonly min: number; readonly max: number }
  readonly bestIteration: number
  readonly referenceUrl: string
  readonly miniatureUrl?: string | null
  readonly panelCount?: number
  readonly turnaroundCompareUrl: string
  readonly backViewUrl: string
  readonly sideViewUrl: string
  readonly telemetry: {
    readonly meshCount: number
    readonly triangleCount: number
    readonly materialCount: number
    readonly uvLayers: readonly string[]
    readonly boneCount: number
    readonly maxBoneInfluences: number
    readonly boundsMeters: {
      readonly width: number
      readonly depth: number
      readonly height: number
      readonly minZ: number
    }
  }
  readonly colorSignatureChecks?: readonly PipelineColorSignatureCheck[]
  readonly silhouetteBands?: {
    readonly head: number
    readonly shoulders: number
    readonly waist: number
    readonly hips: number
    readonly feet: number
    readonly waist_to_shoulder_ratio: number
  }
  readonly silhouetteChecks?: {
    readonly maxWaistToShoulderRatio?: number
    readonly notes?: string
  }
  readonly visualLandmarks?: readonly PipelineVisualLandmark[]
  readonly stageGates: readonly PipelineStageGate[]
  readonly iterations: readonly PipelineIterationEntry[]
  readonly animations: readonly PipelineAnimationReport[]
}

export interface PipelinePilotManifest {
  readonly schemaVersion: string
  readonly generatedAt: string
  readonly pipelineSpecPath: string
  readonly iterationPolicy: { readonly min: number; readonly max: number }
  readonly pilotIds: readonly string[]
  readonly characters: Readonly<Record<string, PipelineCharacterQaReport>>
}

export interface PipelineQaPanelProps {
  readonly selectedModelId: string
  readonly selectedClipName: string | null
  readonly onSelectModel: (modelId: string) => void
  readonly onSelectClip: (clipName: string) => void
}

function statusClass(status: PipelineGateStatus): string {
  if (status === 'PASS') return styles.badgeOk
  if (status === 'WARN') return styles.badgeExtra
  return styles.badgeMiss
}

export function PipelineQaPanel({
  selectedModelId,
  selectedClipName,
  onSelectModel,
  onSelectClip,
}: PipelineQaPanelProps) {
  const [manifest, setManifest] = useState<PipelinePilotManifest | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedIter, setSelectedIter] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/previews/pipeline/pilot_manifest.json', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<PipelinePilotManifest>
      })
      .then((data) => {
        if (!cancelled) {
          setManifest(data)
          setLoadError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Manifesto do pipeline não encontrado.',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const report = manifest?.characters[selectedModelId] ?? null

  useEffect(() => {
    if (report) {
      setSelectedIter(report.bestIteration)
    } else {
      setSelectedIter(null)
    }
  }, [report?.id, report?.bestIteration])

  if (loadError) {
    return (
      <div className={styles.pipelinePanel}>
        <div className={styles.panelCard}>
          <h3 className={styles.panelTitle}>Pipeline 3D · Auditoria</h3>
          <p className={styles.pathText}>
            Manifesto ainda não carregado ({loadError}). Rode{' '}
            <code>python3 tools/blender-characters/run_pilot.py</code> para gerar os
            relatórios de auditoria.
          </p>
        </div>
      </div>
    )
  }

  if (!manifest) {
    return (
      <div className={styles.pipelinePanel}>
        <div className={styles.panelCard}>
          <h3 className={styles.panelTitle}>Carregando relatório do Pipeline 3D...</h3>
        </div>
      </div>
    )
  }

  if (!report) {
    return (
      <div className={styles.pipelinePanel}>
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Pipeline 3D · Pilotos Disponíveis</h3>
            <span className={styles.panelCount}>{manifest.pilotIds.length}</span>
          </div>
          <p className={styles.pathText}>
            O modelo <strong>{selectedModelId}</strong> ainda não foi auditado pelo
            pipeline de personagens. Selecione um piloto já validado abaixo:
          </p>
          <div className={styles.pipelinePilotChips}>
            {manifest.pilotIds.map((pid) => {
              const entry = manifest.characters[pid]
              return (
                <button
                  key={pid}
                  type="button"
                  className={styles.ctrlBtn}
                  onClick={() => onSelectModel(pid)}
                >
                  {entry?.label ?? pid} ({entry?.overallStatus ?? '—'})
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  const activeIterEntry =
    report.iterations.find((it) => it.iteration === selectedIter) ??
    report.iterations[report.iterations.length - 1]
  const panelHeaderLabel =
    report.panelCount === 5
      ? 'Comparação 5 Painéis (Concept | Miniatura -BP | Frente | 3/4 | Iso)'
      : 'Comparação 4 Painéis (Concept | Frente | 3/4 | Mesa Iso)'
  const sigChecks = report.colorSignatureChecks ?? []
  const landmarks = report.visualLandmarks ?? []
  const failedLandmarks = landmarks.filter((l) => l.status === 'FAIL').length

  return (
    <div className={styles.pipelinePanel} aria-label="Painel de QA do Pipeline 3D">
      {/* Cabeçalho do Piloto */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>Pipeline 3D · {report.label}</h3>
          <span className={statusClass(report.overallStatus)}>
            {report.overallStatus}
          </span>
        </div>
        <div className={styles.pathText}>
          Arquétipo: <strong>{report.archetypeLabel}</strong> ({report.archetype}) ·{' '}
          Iterações: <strong>{report.iterationsRun}</strong> (política{' '}
          {report.iterationPolicy.min}–{report.iterationPolicy.max}) · Melhor:{' '}
          <strong>Iter #{report.bestIteration}</strong>
          {report.miniatureUrl ? ' · Miniatura oficial -BP ativa' : ''}
        </div>
        <div className={styles.pipelinePilotChips}>
          {manifest.pilotIds.map((pid) => {
            const entry = manifest.characters[pid]
            const active = pid === report.id
            return (
              <button
                key={pid}
                type="button"
                className={`${styles.ctrlBtn} ${active ? styles.ctrlBtnActive : ''}`}
                onClick={() => onSelectModel(pid)}
              >
                {entry?.label ?? pid} · {entry?.overallStatus ?? '—'}
              </button>
            )
          })}
        </div>
      </div>

      {/* Gates das 8 Etapas (0 a 7) */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>Gates das Etapas (0–7)</h3>
          <span className={styles.panelCount}>{report.stageGates.length} gates</span>
        </div>
        <div className={styles.pipelineGateList}>
          {report.stageGates.map((gate) => (
            <div key={gate.stage} className={styles.pipelineGateRow}>
              <div className={styles.pipelineGateTop}>
                <span className={styles.pipelineGateName}>
                  Etapa {gate.stage} · {gate.name}
                </span>
                <span className={statusClass(gate.status)}>{gate.status}</span>
              </div>
              <span className={styles.pathText}>{gate.summary}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Comparação 4/5 Painéis + Histórico de Iterações */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>{panelHeaderLabel}</h3>
          <span className={styles.panelCount}>
            Iter {activeIterEntry?.iteration ?? report.bestIteration}/{report.iterationsRun}
          </span>
        </div>

        <div className={styles.pillGroup} role="group" aria-label="Selecionar iteração">
          {report.iterations.map((it) => (
            <button
              key={it.iteration}
              type="button"
              className={`${styles.pillBtn} ${
                activeIterEntry?.iteration === it.iteration ? styles.pillBtnActive : ''
              }`}
              onClick={() => setSelectedIter(it.iteration)}
            >
              Iter {String(it.iteration).padStart(2, '0')}
              {it.iteration === report.bestIteration ? ' ★' : ''}
            </button>
          ))}
        </div>

        <a
          href={activeIterEntry?.compareUrl ?? report.turnaroundCompareUrl}
          target="_blank"
          rel="noreferrer"
          className={styles.pipelineImageLink}
          title="Abrir prancha de comparação em tamanho real"
        >
          <img
            src={activeIterEntry?.compareUrl ?? report.turnaroundCompareUrl}
            alt={`Comparação visual de ${report.label}`}
            className={styles.pipelineCompareImg}
          />
        </a>

        {activeIterEntry ? (
          <div className={styles.telemetryGrid}>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Dist. Histograma</span>
              <span className={styles.statValue}>
                {(activeIterEntry.histDistance ?? 0).toFixed(3)}
              </span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Cintura / Ombro</span>
              <span className={styles.statValue}>
                {report.silhouetteBands
                  ? `${report.silhouetteBands.waist_to_shoulder_ratio.toFixed(2)}`
                  : '—'}
              </span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Dist. RGB (Frente)</span>
              <span className={styles.statValue}>
                {activeIterEntry.frontRgbDistance.toFixed(3)}
              </span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Paleta</span>
              <span className={styles.statValue}>{activeIterEntry.paletteStatus}</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Assinatura de Cores & Acentos (8 Buckets) */}
      {sigChecks.length > 0 ? (
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Assinatura de Cores & Acentos</h3>
            <span className={styles.panelCount}>
              {sigChecks.filter((s) => s.status === 'PASS').length}/{sigChecks.length} OK
            </span>
          </div>
          <div className={styles.pipelineGateList}>
            {sigChecks.map((sig) => (
              <div key={sig.bucket} className={styles.pipelineGateRow}>
                <div className={styles.pipelineGateTop}>
                  <span className={styles.pipelineGateName}>{sig.label}</span>
                  <span className={statusClass(sig.status)}>{sig.status}</span>
                </div>
                <span className={styles.pathText}>
                  Atual: <strong>{(sig.actualRatio * 100).toFixed(1)}%</strong> · Faixa
                  esperada: {(sig.minRatio * 100).toFixed(0)}%–{(sig.maxRatio * 100).toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Landmarks Visuais Bloqueantes */}
      {landmarks.length > 0 ? (
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Landmarks Visuais Bloqueantes</h3>
            <span className={styles.panelCount}>
              {failedLandmarks > 0 ? `${failedLandmarks} FAIL` : `${landmarks.length} OK`}
            </span>
          </div>
          <div className={styles.pipelineGateList}>
            {landmarks.map((lm) => (
              <div key={lm.id} className={styles.pipelineGateRow}>
                <div className={styles.pipelineGateTop}>
                  <span className={styles.pipelineGateName}>{lm.label}</span>
                  <span className={statusClass(lm.status)}>{lm.status}</span>
                </div>
                <span className={styles.pathText}>{lm.note}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Auditoria de Animações & Contact Sheets (5 quadros por clipe) */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>
            Auditoria de Animações (5 Quadros + Artefatos)
          </h3>
          <span className={styles.panelCount}>{report.animations.length} clipes</span>
        </div>

        <div className={styles.pipelineAnimList}>
          {report.animations.map((anim) => {
            const active =
              selectedClipName?.toLowerCase() === anim.clip.toLowerCase()
            return (
              <div
                key={anim.clip}
                className={`${styles.pipelineAnimCard} ${
                  active ? styles.pipelineAnimCardActive : ''
                }`}
              >
                <div className={styles.pipelineGateTop}>
                  <button
                    type="button"
                    className={styles.pipelineAnimTitleBtn}
                    onClick={() => onSelectClip(anim.clip)}
                    title="Reproduzir este clipe no palco 3D ao lado"
                  >
                    ▶ {anim.clip} {anim.isLoop ? '(loop)' : '(one-shot)'}
                  </button>
                  <span className={statusClass(anim.status)}>{anim.status}</span>
                </div>

                <a
                  href={anim.contactSheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.pipelineImageLink}
                  title={`Abrir tira de quadros de ${anim.clip}`}
                >
                  <img
                    src={anim.contactSheetUrl}
                    alt={`Tira de 5 quadros da animação ${anim.clip} de ${report.label}`}
                    className={styles.pipelineStripImg}
                  />
                </a>

                <div className={styles.pathText}>
                  Mov: {anim.maxMotionDelta.toFixed(4)} · Loop Δ:{' '}
                  {anim.loopSeamDelta.toFixed(4)} · Chão Z: {anim.groundingMinZ.toFixed(3)}m ·
                  BBox: {anim.bboxExplosionRatio.toFixed(2)}x
                </div>

                {anim.issues.map((msg) => (
                  <div key={msg} className={styles.pipelineIssueText}>
                    ✕ {msg}
                  </div>
                ))}
                {anim.warnings.map((msg) => (
                  <div key={msg} className={styles.pipelineWarnText}>
                    ⚠ {msg}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
