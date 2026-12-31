import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import TimetableScreen from "./TimetableScreen";

const meta = {
  title: "프로토타입/전체화면 - 시간표 + 조건폼",
  component: TimetableScreen,
  parameters: {
    layout: "fullscreen",
  },
} satisfies Meta<typeof TimetableScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 데스크톱: Story = {};

export const 추천결과_로딩: Story = {
  args: { demoState: "loading" },
};

export const 추천결과_없음: Story = {
  args: { demoState: "empty" },
};
