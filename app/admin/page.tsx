import type { Metadata } from 'next';
import AdminDashboard from '@/components/admin/AdminDashboard';

export const metadata: Metadata = {
  title: 'Administración de Agenda | Well Clean RD',
  description:
    'Panel administrativo de Well Clean RD para gestionar disponibilidad semanal y citas.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPage() {
  return <AdminDashboard />;
}
