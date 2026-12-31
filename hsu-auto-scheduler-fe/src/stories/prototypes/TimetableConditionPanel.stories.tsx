import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import TimetableConditionPanel from "./TimetableConditionPanel";

const meta = {
  title: "프로토타입/시간표 조건 폼 (재구성)",
  component: TimetableConditionPanel,
  parameters: {
    layout: "centered",
  },
  argTypes: {
    variant: {
      control: "inline-radio",
      options: ["panel", "drawer"],
      description: "panel=데스크톱 사이드패널, drawer=모바일 바텀시트",
    },
  },
} satisfies Meta<typeof TimetableConditionPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 데스크톱_사이드패널: Story = {
  args: { variant: "panel" },
};

export const 모바일_바텀시트: Story = {
  args: { variant: "drawer" },
  parameters: {
    viewport: { defaultViewport: "mobile1" },
    layout: "fullscreen",
  },
};
