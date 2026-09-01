This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

В сверху по центру должен быть кнопка начать тестирование типа на кыргызском. При нажатии на кнопку все 4 ИИ должны проходить тест математика 1. После нажатии вместо кнопки начать тест должен отображаться таймер от 30 минут. И после заверщение все ИИ всех вопросов математики 1, вместо таймера отображается кнопка Начать математика 2 и т.д.

Для математика 1 - 30 минут

Математика 2 - 60 минут

Окшоштуктар жана сүйлөмдөрдү толуктоо - 30 минут

Окуп жана түшүнүү - 60 минут

Кыргыз тилинин практикалык грамматикасы - 35 минут



Если ИИ завершат до оканчание таймера, то не ждем таймера.



Внизу таймера должен быть 4 окна. Там должен быть отображена какой ИИ какую вопрос рашает и какой вариант выбрал, правильно или нет.



Все информации прохождение тестов должен храниться в БД. 



Проанализируй все проект, схему БД и потом реализуй профессионально.