/** @type {import('tailwindcss').Config} */
export default {
  // Tailwind が使用クラスを検出するファイル。ここに含まれないと CSS が生成されません。
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};
