import { createFileRoute } from "@tanstack/react-router";
import { NeedsProfile, SectionCard, useMyProfile } from "@/components/account-profile";
import { PhotoPicker } from "@/components/photo-picker";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/account/photo")({
  head: () => privatePage("Your photo"),
  component: Photo,
});

function Photo() {
  const full = useMyProfile();
  if (!full) return <NeedsProfile />;
  const { photoUrl, firstName } = full.profile;
  return (
    <SectionCard
      title="Photo"
      description="A clear, friendly photo of you. It's also the picture when you share your profile. JPG, PNG, WebP or HEIC, up to 8MB."
    >
      <PhotoPicker photoUrl={photoUrl} name={firstName} />
    </SectionCard>
  );
}
