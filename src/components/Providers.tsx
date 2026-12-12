'use client';

import { DatesProvider } from '@mantine/dates';
import { ModalsProvider } from '@mantine/modals';
import 'dayjs/locale/es';
import { Notifications } from '@mantine/notifications';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <DatesProvider settings={{ locale: 'es', firstDayOfWeek: 1 }}>
    <ModalsProvider modalProps={{ centered: true, transitionProps: { transition: 'pop', duration: 160 } }}>
      <Notifications position="bottom-right" zIndex={1000} />
      {children}
    </ModalsProvider>
    </DatesProvider>
  );
}
