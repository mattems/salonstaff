import { PhotoEditor } from '@/components/photo-editor';
import { Screen } from '@/components/screen';
import { useAuth, useUser } from '@/lib/auth';
import { splitName } from '@/lib/format';

/** A salon team member's picture (D-31): by their name for their teams, and by their messages. */
export default function AccountPhotoScreen() {
  const user = useUser();
  const { refresh } = useAuth();
  return (
    <Screen>
      <PhotoEditor
        photoUrl={user.photoUrl}
        {...splitName(user.name)}
        hint="Shown next to your name to your salons’ teams, and to job seekers by your messages."
        onChange={() => void refresh()}
      />
    </Screen>
  );
}
