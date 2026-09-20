import { barreSpans, diagramWindow } from "../../lib/chords/diagram";

type ChordDiagramProps = {
  frets: number[]; // casas absolutas, índice 0 = 6ª corda; -1 = abafada, 0 = solta
  fingers?: number[];
  barres?: number[];
  size?: "sm" | "md" | "lg";
  showFingers?: boolean;
  title?: string;
  bottomRows?: string[][]; // linhas de texto sob as cordas (notas, intervalos)
  highlightRoot?: boolean[]; // corda a corda: tônica em vermelho
  start?: number; // força a primeira casa mostrada (editor)
  editable?: boolean; // áreas clicáveis nas casas e no topo de cada corda
  onCellClick?: (stringIndex: number, fret: number) => void;
  onTopClick?: (stringIndex: number) => void;
};

// "6ª corda" para o índice 0 (a 6ª é a mais grave, à esquerda).
const stringLabel = (index: number) => `${6 - index}ª corda`;

// Geometria do tamanho md; sm e lg só mudam a escala (viewBox fixo).
const STRING_GAP = 22;
const FRET_HEIGHT = 28;
const DOT_RADIUS = 9;
// Rótulo da casa. O arquivo da etapa dizia 30; com 36 o "10ª" cabe sem encostar
// na ponta da pestana, que avança DOT_RADIUS à esquerda da 6ª corda.
const LEFT = 36;
const TOP = 34; // marcadores × e ○ + pestana
const BOTTOM = 12;
const BOTTOM_ROW_HEIGHT = 18;
const RIGHT = 12;
const MARKER_Y = TOP - 14;
const MARKER_SIZE = 5.5;

const SCALE = { sm: 0.7, md: 1, lg: 1.3 };

const LINE = "var(--mantine-color-dimmed)";
const DOT = "var(--mantine-color-blue-5)";
const ROOT_DOT = "var(--mantine-color-red-6)";
const TEXT = "var(--mantine-color-text)";

export function ChordDiagram({
  frets,
  fingers,
  barres = [],
  size = "md",
  showFingers = false,
  title,
  bottomRows = [],
  highlightRoot = [],
  start: startProp,
  editable = false,
  onCellClick,
  onTopClick,
}: ChordDiagramProps) {
  const auto = diagramWindow(frets);
  const start = startProp ?? auto.start;
  const maxFret = Math.max(start, ...frets);
  const rows = Math.max(5, maxFret - start + 1);
  const spans = barreSpans(frets, barres);

  const width = LEFT + STRING_GAP * (frets.length - 1) + RIGHT;
  const boardBottom = TOP + FRET_HEIGHT * rows;
  const height = boardBottom + BOTTOM + BOTTOM_ROW_HEIGHT * bottomRows.length;
  const x = (string: number) => LEFT + string * STRING_GAP;
  const fretY = (line: number) => TOP + line * FRET_HEIGHT;
  const dotY = (fret: number) => TOP + (fret - start + 0.5) * FRET_HEIGHT;

  return (
    <svg
      role="img"
      viewBox={`0 0 ${width} ${height}`}
      width={width * SCALE[size]}
      height={height * SCALE[size]}
      data-frets={frets.join(",")}
      data-start={start}
    >
      {title && <title>{title}</title>}

      {/* Cordas: da 6ª (esquerda) para a 1ª (direita). */}
      {frets.map((_, i) => (
        <line key={`s${i}`} x1={x(i)} y1={fretY(0)} x2={x(i)} y2={fretY(rows)} stroke={LINE} strokeWidth={1.2} />
      ))}

      {/* Trastes; no nut a linha de cima é grossa. */}
      {Array.from({ length: rows + 1 }, (_, line) => (
        <line
          key={`f${line}`}
          x1={x(0)}
          y1={fretY(line)}
          x2={x(frets.length - 1)}
          y2={fretY(line)}
          stroke={LINE}
          strokeWidth={line === 0 && start === 1 ? 4 : 1.2}
          strokeLinecap="square"
        />
      ))}

      {start > 1 && (
        <text x={LEFT - DOT_RADIUS - 3} y={fretY(0) + FRET_HEIGHT / 2} textAnchor="end" dominantBaseline="central" fontSize={12} fill={TEXT}>
          {`${start}ª`}
        </text>
      )}

      {/* Acima do nut: × abafada, ○ solta. */}
      {frets.map((f, i) =>
        f === -1 ? (
          <g key={`m${i}`} stroke={TEXT} strokeWidth={1.6} strokeLinecap="round">
            <line x1={x(i) - MARKER_SIZE} y1={MARKER_Y - MARKER_SIZE} x2={x(i) + MARKER_SIZE} y2={MARKER_Y + MARKER_SIZE} />
            <line x1={x(i) - MARKER_SIZE} y1={MARKER_Y + MARKER_SIZE} x2={x(i) + MARKER_SIZE} y2={MARKER_Y - MARKER_SIZE} />
          </g>
        ) : f === 0 ? (
          <circle
            key={`m${i}`}
            cx={x(i)}
            cy={MARKER_Y}
            r={MARKER_SIZE}
            fill="none"
            stroke={highlightRoot[i] ? ROOT_DOT : TEXT}
            strokeWidth={1.6}
          />
        ) : null,
      )}

      {spans.map((span) => (
        <rect
          key={`b${span.fret}`}
          x={x(span.from) - DOT_RADIUS}
          y={dotY(span.fret) - DOT_RADIUS}
          width={x(span.to) - x(span.from) + 2 * DOT_RADIUS}
          height={2 * DOT_RADIUS}
          rx={DOT_RADIUS}
          fill={DOT}
        />
      ))}

      {frets.map((f, i) =>
        f > 0 ? (
          <g key={`d${i}`}>
            <circle cx={x(i)} cy={dotY(f)} r={DOT_RADIUS} fill={highlightRoot[i] ? ROOT_DOT : DOT} />
            {showFingers && fingers && fingers[i] > 0 && (
              <text
                x={x(i)}
                y={dotY(f)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={11}
                fontWeight={700}
                fill="white"
              >
                {fingers[i]}
              </text>
            )}
          </g>
        ) : null,
      )}
      {/* Áreas clicáveis do editor: o topo de cada corda e cada casa. */}
      {editable &&
        frets.map((_, i) => (
          <rect
            key={`top${i}`}
            role="button"
            aria-label={`${stringLabel(i)}: solta/abafada`}
            x={x(i) - STRING_GAP / 2}
            y={0}
            width={STRING_GAP}
            height={TOP}
            fill="transparent"
            style={{ cursor: "pointer" }}
            onClick={() => onTopClick?.(i)}
          />
        ))}
      {editable &&
        frets.map((_, i) =>
          Array.from({ length: rows }, (_, line) => {
            const fret = start + line;
            return (
              <rect
                key={`cell${i}-${fret}`}
                role="button"
                aria-label={`${stringLabel(i)}, casa ${fret}`}
                x={x(i) - STRING_GAP / 2}
                y={fretY(line)}
                width={STRING_GAP}
                height={FRET_HEIGHT}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onClick={() => onCellClick?.(i, fret)}
              />
            );
          }),
        )}

      {/* Notas e intervalos sob cada corda; a 2ª linha fica mais fraca. */}
      {bottomRows.map((row, line) =>
        row.map((label, i) =>
          label ? (
            <text
              key={`t${line}-${i}`}
              x={x(i)}
              y={boardBottom + BOTTOM + BOTTOM_ROW_HEIGHT * line + 4}
              textAnchor="middle"
              dominantBaseline="hanging"
              fontSize={11}
              fontWeight={line === 0 ? 600 : 400}
              fill={line === 0 ? TEXT : LINE}
            >
              {label}
            </text>
          ) : null,
        ),
      )}
    </svg>
  );
}
