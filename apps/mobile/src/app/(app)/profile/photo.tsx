import { profileSection } from '@/components/needs-profile';
import { PhotoEditor } from '@/components/photo-editor';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useAuth } from '@/lib/auth';

export default profileSection(PhotoScreen);

function PhotoScreen() {
  const { data, error, loading, reload, setData } = useMyProfile();
  const { refresh: refreshMe } = useAuth();

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const p = data.profile;

  function setPhoto(photoUrl: string | null) {
    setData((prev) => (prev ? { ...prev, profile: { ...prev.profile, photoUrl } } : prev));
    void refreshMe();
  }

  return (
    <Screen>
      <StaleBanner message={error} onRetry={reload} />
      <PhotoEditor
        photoUrl={p.photoUrl}
        firstName={p.firstName}
        lastName={p.lastName}
        hint="A clear, friendly photo of you."
        onChange={setPhoto}
      />
    </Screen>
  );
}
