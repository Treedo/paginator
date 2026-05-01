import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { FilterCell } from '../components/filter-cell.js';
import { emptyFilterCell, type FilterCellState } from '../filters.js';

const meta: Meta<typeof FilterCell> = {
  title: 'UI/FilterCell',
  component: FilterCell,
  tags: ['autodocs'],
};
export default meta;

function Wrapper({ type, enumOptions }: { type: string; enumOptions?: { value: string; label: string }[] }) {
  const [state, setState] = useState<FilterCellState>(emptyFilterCell());
  return (
    <div style={{ width: 240, padding: 8 }}>
      <FilterCell
        column={{ id: 'demo', header: 'Demo', filter: type as never, enumOptions: enumOptions as never }}
        value={state}
        onChange={setState}
      />
      <pre style={{ marginTop: 12, fontSize: 11 }}>{JSON.stringify(state, null, 2)}</pre>
    </div>
  );
}

export const Text: StoryObj = { render: () => <Wrapper type="text" /> };
export const Number_: StoryObj = { name: 'Number', render: () => <Wrapper type="number" /> };
export const Range: StoryObj = { render: () => <Wrapper type="range" /> };
export const Date_: StoryObj = { name: 'Date', render: () => <Wrapper type="date" /> };
export const Boolean_: StoryObj = { name: 'Boolean', render: () => <Wrapper type="boolean" /> };
export const Enum: StoryObj = {
  render: () => (
    <Wrapper type="enum" enumOptions={[
      { value: 'new', label: 'New' },
      { value: 'paid', label: 'Paid' },
      { value: 'shipped', label: 'Shipped' },
    ]} />
  ),
};
