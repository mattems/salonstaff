import { useRouter } from 'expo-router';

import { EmptyView } from '@/components/state-views';
import { useAuth } from '@/lib/auth';

/** Shown on a profile section before there's a profile to add to. */
export function NeedsProfile() {
  const router = useRouter();
  const { user } = useAuth();
  // Job seekers have a verified mobile (D-61): after "Lost your number?", add one before setting up.
  if (!user?.phoneNumber) {
    return (
      <EmptyView
        icon="phone"
        title="Add your mobile to look for work"
        actionLabel="Add your mobile"
        onAction={() => router.push('/add-mobile')}
      />
    );
  }
  return (
    <EmptyView
      icon="edit"
      title="Finish setting up"
      actionLabel="Continue setup"
      onAction={() => router.push('/setup/name')}
    />
  );
}

/** A profile section screen: shows `NeedsProfile` until there is a profile, then the section. */
export function profileSection(Section: () => React.ReactNode) {
  return function ProfileSection() {
    const { user } = useAuth();
    return user?.profile ? <Section /> : <NeedsProfile />;
  };
}
