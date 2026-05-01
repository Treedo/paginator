import type { Meta, StoryObj } from '@storybook/react';
import { DataGrid } from '../data-grid.js';
import { MockProvider } from '../../.storybook/MockProvider.js';

const meta: Meta<typeof DataGrid> = {
  title: 'UI/DataGrid',
  component: DataGrid,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MockProvider>
        <div style={{ padding: 16 }}>
          <Story />
        </div>
      </MockProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof DataGrid>;

const baseColumns = [
  { id: 'id',         header: '#',       width: 80 },
  { id: 'created_at', header: 'Created', width: 180 },
  { id: 'client',     header: 'Client',  width: 200, filter: 'text' as const },
  { id: 'status',     header: 'Status',  width: 140, filter: 'enum' as const,
    enumOptions: [
      { value: 'new',       label: 'New' },
      { value: 'paid',      label: 'Paid' },
      { value: 'shipped',   label: 'Shipped' },
      { value: 'cancelled', label: 'Cancelled' },
    ] },
  { id: 'total',      header: 'Total',   width: 120, filter: 'range' as const },
];

export const Default: Story = {
  args: {
    qid: 'orders.demo',
    columns: baseColumns,
    height: 480,
  },
};

export const DarkTheme: Story = {
  args: { ...Default.args, theme: 'dark' },
  parameters: { themes: { themeOverride: 'dark' } },
};

export const NoFilterRow: Story = {
  args: { ...Default.args, showFilterRow: false },
};

export const NoGlobalSearch: Story = {
  args: { ...Default.args, showGlobalSearch: false },
};

export const CompactRows: Story = {
  args: { ...Default.args, rowHeight: 28, headerHeight: 32 },
};

export const TallTable: Story = {
  args: { ...Default.args, height: 720 },
};

export const Live: Story = {
  args: { ...Default.args, live: true },
  parameters: {
    docs: {
      description: {
        story: 'У моку live SSE не активний — у реальній грі це призведе до banner «↑ N нових записів».',
      },
    },
  },
};
