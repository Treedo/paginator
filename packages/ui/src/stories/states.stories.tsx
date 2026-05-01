import type { Meta, StoryObj } from '@storybook/react';
import { EmptyState, ErrorState } from '../components/states.js';

const empty: Meta<typeof EmptyState> = {
  title: 'UI/States/Empty',
  component: EmptyState,
  tags: ['autodocs'],
};
export default empty;

type EmptyStory = StoryObj<typeof EmptyState>;
export const Default: EmptyStory = { args: {} };
export const CustomMessage: EmptyStory = { args: { message: 'Замовлень ще немає' } };

export const Error: StoryObj<typeof ErrorState> = {
  render: (args) => <ErrorState {...args} />,
  args: {
    error: new Error('ECONNREFUSED 127.0.0.1:5432'),
    onRetry: () => alert('retry'),
  },
};
