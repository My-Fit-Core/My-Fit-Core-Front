import AccountGate from '@/routes/AccountGate';
import { AppRoutes } from '@/routes/AppRoutes';

export default function App() {
  return (
    <AccountGate>
      <AppRoutes />
    </AccountGate>
  );
}
