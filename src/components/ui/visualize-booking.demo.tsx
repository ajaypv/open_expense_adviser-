// demo.tsx
import MonthBookings, { type CalendarEvent } from '@/components/ui/visualize-booking';

const now = new Date();
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const day = (d: number) => `${month}-${String(d).padStart(2, '0')}`;

const events: Record<string, CalendarEvent[]> = {
  [day(2)]: [
    { id: 'a', title: 'Design Review Meeting', meta: '10:00 AM', detail: 'Alice Johnson, Mark Lee', foot: 'Zoom', tone: 'var(--accent)' },
    { id: 'b', title: 'Sprint Planning', meta: '1:00 PM', detail: 'Tom Hanks, Jessica White', foot: 'Google Meet', tone: 'var(--accent)' },
  ],
  [day(8)]: [{ id: 'c', title: 'Strategy Meeting', meta: '2:00 PM', detail: 'Robert Green, David Lee', foot: 'Google Meet', tone: 'var(--accent)' }],
  [day(17)]: [
    { id: 'd', title: 'Weekly Standup', meta: '9:00 AM', detail: 'David Lee, Sophia Young', foot: 'Microsoft Teams', tone: 'var(--good-text)' },
    { id: 'e', title: 'Client Update', meta: '11:00 AM', detail: 'Sara Parker, Kumail Nanji', foot: 'In-person', tone: 'var(--good-text)' },
  ],
};

const InteractiveCalendarDemo = () => {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-start bg-bg px-4 py-10 md:justify-center">
      <div className="w-full max-w-lg">
        <MonthBookings month={month} events={events} listTitle="Bookings" listHint="See upcoming and past events booked through your event type links." noun="bookings" />
      </div>
    </main>
  );
};

export { InteractiveCalendarDemo as DemoOne };
