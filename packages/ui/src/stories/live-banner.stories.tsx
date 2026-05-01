import type { Meta, StoryObj } from '@storybook/react';
import { LiveBannerView } from '../components/live-banner.js';

const meta: Meta<typeof LiveBannerView> = {
  title: 'UI/LiveBanner',
  component: LiveBannerView,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof LiveBannerView>;

export const Single: Story = { args: { count: 1, onClick: () => {} } };
export const Many: Story = { args: { count: 42, onClick: () => {} } };
export const Hidden: Story = { args: { count: 0, onClick: () => {} } };
