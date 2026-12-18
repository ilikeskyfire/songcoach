'use client';

import { memo } from 'react';

import type { LayoutNote, LayoutRow, ScoreLayout } from '../lib/score-layout';

interface ScoreRowProps {
  row: LayoutRow;
  activeNoteId: string | null;
  activeMeasureIndex: number | null;
  onSelectMeasure: (index: number) => void;
}

function NoteGlyph({ note, active }: { note: LayoutNote; active: boolean }) {
  return (
    <g className={active ? 'note is-active' : 'note'}>
      {active ? (
        <rect
          className="note-bg"
          x={note.box.x - 2}
          y={note.baselineY - 26}
          width={note.box.width + 4}
          height={38}
          rx={9}
        />
      ) : null}
      {note.accidental ? (
        <text className="note-accidental" x={note.x - 14} y={note.baselineY}>
          {note.accidental}
        </text>
      ) : null}
      <text className="note-digit" x={note.x} y={note.baselineY}>
        {note.degreeText}
      </text>
      {note.dashes.map((dash, index) => (
        <line
          key={`dash-${index}`}
          className="note-dash"
          x1={dash.x - 7}
          x2={dash.x + 7}
          y1={dash.y}
          y2={dash.y}
        />
      ))}
      {note.underlines.map((y, index) => (
        <line
          key={`underline-${index}`}
          className="note-underline"
          x1={note.x - 9}
          x2={note.x + 9}
          y1={y}
          y2={y}
        />
      ))}
      {note.dot ? <circle className="note-dot" cx={note.dot.x} cy={note.dot.y} r={2.6} /> : null}
      {note.highDots.map((dot, index) => (
        <circle key={`high-${index}`} className="note-dot" cx={dot.x} cy={dot.y} r={2.6} />
      ))}
      {note.lowDots.map((dot, index) => (
        <circle key={`low-${index}`} className="note-dot" cx={dot.x} cy={dot.y} r={2.6} />
      ))}
    </g>
  );
}

const ScoreRow = memo(function ScoreRow({
  row,
  activeNoteId,
  activeMeasureIndex,
  onSelectMeasure,
}: ScoreRowProps) {
  return (
    <g>
      {row.label ? (
        <text className="score-label" x={row.label.x} y={row.label.y}>
          {row.label.text}
        </text>
      ) : null}
      {row.measures.map((measure) => {
        const isActive = activeMeasureIndex === measure.index;
        return (
          <g key={measure.index} className={isActive ? 'measure is-active' : 'measure'}>
            {isActive ? (
              <rect
                className="measure-bg"
                x={measure.x - 2}
                y={measure.contentTop - 6}
                width={measure.width + 4}
                height={measure.contentBottom - measure.contentTop + 6}
                rx={12}
              />
            ) : null}
            <text className="bar-number" x={measure.x + 2} y={measure.contentTop + 12}>
              {measure.barNumber}
            </text>
            <line
              className="barline"
              x1={measure.x + measure.width}
              y1={measure.contentTop + 22}
              x2={measure.x + measure.width}
              y2={measure.contentBottom}
            />
            {measure.notes.map((note) => (
              <NoteGlyph key={note.id} note={note} active={note.id === activeNoteId} />
            ))}
            <rect
              className="measure-hit"
              x={measure.x}
              y={row.y}
              width={measure.width}
              height={row.height}
              onClick={() => onSelectMeasure(measure.index)}
            />
          </g>
        );
      })}
    </g>
  );
});

interface ScoreViewProps {
  layout: ScoreLayout;
  activeNoteId: string | null;
  activeMeasureIndex: number | null;
  activeRowIndex: number | null;
  onSelectMeasure: (index: number) => void;
}

export function ScoreView({
  layout,
  activeNoteId,
  activeMeasureIndex,
  activeRowIndex,
  onSelectMeasure,
}: ScoreViewProps) {
  return (
    <svg
      className="score"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width="100%"
      height={layout.height}
      role="img"
      aria-label="简谱：播放时当前音符与小节会高亮"
    >
      {layout.rows.map((row) => {
        const inRow = activeRowIndex === row.index;
        return (
          <ScoreRow
            key={row.index}
            row={row}
            activeNoteId={inRow ? activeNoteId : null}
            activeMeasureIndex={inRow ? activeMeasureIndex : null}
            onSelectMeasure={onSelectMeasure}
          />
        );
      })}
    </svg>
  );
}
