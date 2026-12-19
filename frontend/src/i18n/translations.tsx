import React, { createContext, useContext, useState } from 'react';

export type Lang = 'uz' | 'ru' | 'en';

const DICT: Record<Lang, Record<string, string>> = {
  en: {
    yourBalance: 'Your balance',
    deposit: 'Deposit',
    backpack: 'Backpack',
    invite: 'Invite',
    home: 'Home',
    leaderboard: 'Leaderboard',
    earn: 'Earn',
    free: 'FREE',
    openDailyBox: 'Open Daily Box',
    skipAnimation: 'Skip Animation',
    topUpBalance: 'Top Up Balance',
    dailyRewards: 'Daily Rewards',
    collectionsInBox: 'Collections in this Box',
    depositTitle: 'Top Up Balance',
    tonTab: 'TON Wallet',
    starsTab: 'Telegram Stars',
    connectWallet: 'Connect Wallet',
    disconnect: 'Disconnect',
    notConnected: 'Not connected',
    amountTon: 'Amount (TON)',
    amountStars: 'Choose Stars Package',
    payViaStars: 'Pay with Telegram Stars',
    instantTestConfirm: 'Test Mode: Instant Confirm',
    checkTonPayment: 'Check TON Payment',
    myBackpack: 'My Backpack',
    depositGift: 'Deposit Gift',
    sellAll: 'Sell All',
    withdraw: 'Withdraw',
    sell: 'Sell',
    inviteTitle: 'Invite Friends & Earn',
    shareTelegram: 'Share in Telegram',
    copy: 'Copy',
    activatePromo: 'Activate Promocode',
    apply: 'Apply',
    tasksRewards: 'Tasks & Rewards',
    placeBet: 'Place Bet',
    startMines: 'Start Mines',
    cashOut: 'Cash Out',
    joinBattle: 'Join the Battle',
    joinIce: 'Join Ice',
    joinFire: 'Join Fire',
    rolling: 'Rolling...',
    dropAnother: 'Drop Another Ball',
    soundOn: 'Sound On',
    soundOff: 'Sound Off',
  },
  uz: {
    yourBalance: 'Balansingiz',
    deposit: "To'ldirish",
    backpack: 'Ryukzak',
    invite: 'Taklif',
    home: 'Asosiy',
    leaderboard: 'Reyting',
    earn: 'Topish',
    free: 'BEPUL',
    openDailyBox: 'Kunlik keysni ochish',
    skipAnimation: "Animatsiyani o'tkazish",
    topUpBalance: "Balansni to'ldirish",
    dailyRewards: 'Kunlik mukofotlar',
    collectionsInBox: "Keys ichidagi sovg'alar",
    depositTitle: "Balansni to'ldirish",
    tonTab: 'TON Hamyon',
    starsTab: 'Telegram Stars',
    connectWallet: 'Hamyon ulash',
    disconnect: 'Uzish',
    notConnected: 'Ulanmagan',
    amountTon: 'Miqdor (TON)',
    amountStars: 'Stars paketini tanlang',
    payViaStars: "Telegram Stars orqali to'lash",
    instantTestConfirm: 'Test rejimi: Darhol tasdiqlash',
    checkTonPayment: "TON to'lovini tekshirish",
    myBackpack: 'Mening Ryukzagim',
    depositGift: "Sovg'a kiritish",
    sellAll: 'Hammasini sotish',
    withdraw: 'Yechib olish',
    sell: 'Sotish',
    inviteTitle: "Do'stlarni taklif qiling va toping",
    shareTelegram: 'Telegramda ulashish',
    copy: 'Nusxalash',
    activatePromo: 'Promokodni faollashtirish',
    apply: 'Tasdiqlash',
    tasksRewards: 'Vazifalar va mukofotlar',
    placeBet: 'Tikish',
    startMines: 'Mines boshlash',
    cashOut: 'Yutuqni olish',
    joinBattle: "Jangga qo'shilish",
    joinIce: 'Muz jamoasi',
    joinFire: 'Olov jamoasi',
    rolling: 'Aylanmoqda...',
    dropAnother: 'Yana sharcha tashlash',
    soundOn: 'Ovoz yoqilgan',
    soundOff: "Ovoz o'chirilgan",
  },
  ru: {
    yourBalance: 'Ваш баланс',
    deposit: 'Пополнить',
    backpack: 'Рюкзак',
    invite: 'Друзья',
    home: 'Главная',
    leaderboard: 'Лидеры',
    earn: 'Задания',
    free: 'БЕСПЛ.',
    openDailyBox: 'Открыть ежедневный кейс',
    skipAnimation: 'Пропустить анимацию',
    topUpBalance: 'Пополнить баланс',
    dailyRewards: 'Ежедневные награды',
    collectionsInBox: 'Подарки в этом кейсе',
    depositTitle: 'Пополнение баланса',
    tonTab: 'TON Кошелёк',
    starsTab: 'Telegram Stars',
    connectWallet: 'Подключить',
    disconnect: 'Отключить',
    notConnected: 'Не подключён',
    amountTon: 'Сумма (TON)',
    amountStars: 'Выберите пакет Stars',
    payViaStars: 'Оплатить Telegram Stars',
    instantTestConfirm: 'Тест-режим: Мгновенно зачислить',
    checkTonPayment: 'Проверить TON оплату',
    myBackpack: 'Мой рюкзак',
    depositGift: 'Внести подарок',
    sellAll: 'Продать всё',
    withdraw: 'Вывести',
    sell: 'Продать',
    inviteTitle: 'Приглашай друзей и зарабатывай',
    shareTelegram: 'Поделиться в Telegram',
    copy: 'Копировать',
    activatePromo: 'Активировать промокод',
    apply: 'Применить',
    tasksRewards: 'Задания и награды',
    placeBet: 'Сделать ставку',
    startMines: 'Начать Mines',
    cashOut: 'Забрать выигрыш',
    joinBattle: 'Вступить в бой',
    joinIce: 'За Лёд',
    joinFire: 'За Огонь',
    rolling: 'Бросок...',
    dropAnother: 'Бросить ещё шарик',
    soundOn: 'Звук вкл.',
    soundOff: 'Звук выкл.',
  },
};

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  cycleLang: () => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'uz',
  setLang: () => {},
  cycleLang: () => {},
  t: (k) => k,
});

const ORDER: Lang[] = ['uz', 'ru', 'en'];

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('epic_lang') as Lang | null;
    return saved && ORDER.includes(saved) ? saved : 'uz';
  });

  const setLang = (next: Lang) => {
    setLangState(next);
    localStorage.setItem('epic_lang', next);
  };

  const cycleLang = () => {
    const next = ORDER[(ORDER.indexOf(lang) + 1) % ORDER.length];
    setLang(next);
  };

  const t = (key: string) => DICT[lang][key] || DICT.en[key] || key;

  return (
    <I18nContext.Provider value={{ lang, setLang, cycleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n() {
  return useContext(I18nContext);
}
