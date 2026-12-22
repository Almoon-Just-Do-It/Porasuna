import React, { createContext, useContext, useEffect } from 'react';
import { useAuth } from './AuthContext';

export type Lang = 'en' | 'bn';

const dict: Record<Lang, Record<string, string>> = {
  en: {
    'app.name': 'Smart Career',
    'app.tagline': 'Exam & Job Manager',
    'nav.dashboard': 'Dashboard',
    'nav.planner': 'My Study Plan',
    'nav.syllabus': 'Syllabus Manager',
    'nav.daily_learning': 'Daily Learning',
    'nav.exams': 'Daily Examination',
    'nav.model_tests': 'Model Tests',
    'nav.analytics': 'Results & Analytics',
    'nav.assistant': 'AI Study Assistant',
    'nav.jobs': 'Job Opportunities',
    'nav.applications': 'My Applications',
    'nav.calendar': 'Calendar',
    'nav.materials': 'Study Materials',
    'nav.timer': 'Focus Timer',
    'nav.settings': 'Settings',
    'nav.signout': 'Sign out',
    'settings.title': 'Settings',
    'settings.subtitle': 'Customize your schedule, exam preferences, language, and theme.',
    'settings.profile': 'Profile & Preferences',
    'settings.name': 'Name',
    'settings.language': 'Language',
    'settings.theme': 'Theme',
    'settings.timezone': 'Timezone',
    'settings.study_exam': 'Study & Exam Settings',
    'settings.target_exam': 'Target exam',
    'settings.daily_hours': 'Daily study hours target',
    'settings.exam_time': 'Daily exam time (HH:MM)',
    'settings.exam_duration': 'Exam duration (minutes)',
    'settings.negative': 'Default negative marking (per wrong MCQ)',
    'settings.notifications': 'Enable notifications',
    'settings.routine': 'Daily Routine (reference)',
    'settings.save': 'Save Settings',
    'settings.saving': 'Saving...',
    'settings.saved': 'Settings saved.',
    'settings.lang_note': 'Language changes apply across the app after saving.',
    'common.loading': 'Loading...',
    'common.light': 'Light',
    'common.dark': 'Dark',
    'common.english': 'English',
    'common.bangla': 'Bangla (বাংলা)',
  },
  bn: {
    'app.name': 'স্মার্ট ক্যারিয়ার',
    'app.tagline': 'পরীক্ষা ও চাকরি ম্যানেজার',
    'nav.dashboard': 'ড্যাশবোর্ড',
    'nav.planner': 'আমার স্টাডি প্ল্যান',
    'nav.syllabus': 'সিলেবাস ম্যানেজার',
    'nav.daily_learning': 'দৈনিক পড়াশোনা',
    'nav.exams': 'দৈনিক পরীক্ষা',
    'nav.model_tests': 'মডেল টেস্ট',
    'nav.analytics': 'ফলাফল ও বিশ্লেষণ',
    'nav.assistant': 'এআই স্টাডি সহকারী',
    'nav.jobs': 'চাকরির সুযোগ',
    'nav.applications': 'আমার আবেদনসমূহ',
    'nav.calendar': 'ক্যালেন্ডার',
    'nav.materials': 'স্টাডি ম্যাটেরিয়াল',
    'nav.timer': 'ফোকাস টাইমার',
    'nav.settings': 'সেটিংস',
    'nav.signout': 'সাইন আউট',
    'settings.title': 'সেটিংস',
    'settings.subtitle': 'আপনার সময়সূচি, পরীক্ষার পছন্দ, ভাষা এবং থিম কাস্টমাইজ করুন।',
    'settings.profile': 'প্রোফাইল ও পছন্দসমূহ',
    'settings.name': 'নাম',
    'settings.language': 'ভাষা',
    'settings.theme': 'থিম',
    'settings.timezone': 'টাইমজোন',
    'settings.study_exam': 'পড়াশোনা ও পরীক্ষার সেটিংস',
    'settings.target_exam': 'টার্গেট পরীক্ষা',
    'settings.daily_hours': 'দৈনিক পড়াশোনার লক্ষ্য (ঘণ্টা)',
    'settings.exam_time': 'দৈনিক পরীক্ষার সময় (HH:MM)',
    'settings.exam_duration': 'পরীক্ষার সময়কাল (মিনিট)',
    'settings.negative': 'ডিফল্ট নেগেটিভ মার্কিং (প্রতি ভুল MCQ)',
    'settings.notifications': 'নোটিফিকেশন চালু রাখুন',
    'settings.routine': 'দৈনিক রুটিন (রেফারেন্স)',
    'settings.save': 'সেটিংস সংরক্ষণ করুন',
    'settings.saving': 'সংরক্ষণ হচ্ছে...',
    'settings.saved': 'সেটিংস সংরক্ষণ হয়েছে।',
    'settings.lang_note': 'সংরক্ষণ করার পর পুরো অ্যাপে ভাষা পরিবর্তন হবে।',
    'common.loading': 'লোড হচ্ছে...',
    'common.light': 'লাইট',
    'common.dark': 'ডার্ক',
    'common.english': 'English',
    'common.bangla': 'বাংলা',
  },
};

interface Ctx {
  lang: Lang;
  t: (key: string) => string;
}

const LanguageContext = createContext<Ctx>({ lang: 'en', t: (k) => k });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const lang: Lang = user?.language === 'bn' ? 'bn' : 'en';

  useEffect(() => {
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    document.documentElement.dataset.lang = lang;
  }, [lang]);

  const t = (key: string) => dict[lang][key] || dict.en[key] || key;
  return <LanguageContext.Provider value={{ lang, t }}>{children}</LanguageContext.Provider>;
}

export const useI18n = () => useContext(LanguageContext);
