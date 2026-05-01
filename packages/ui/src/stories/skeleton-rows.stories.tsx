import type { Meta, StoryObj } from '@storybook/react';
import { SkeletonRows } from '../components/skeleton-rows.js';

const meta: Meta<typeof SkeletonRows> = {
  title: 'UI/SkeletonRows',
  component: SkeletonRows,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof SkeletonRows>;

export const Few: Story = { args: { count: 3, columns: 5, rowHeight: 36 } };
export const Many: Story = { args: { count: 20, columns: 8, rowHeight: 36 } };
