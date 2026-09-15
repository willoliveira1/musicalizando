import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/PageHeader";

export function SongsPage() {
  return (
    <>
      <PageHeader title="Repertório" />
      <EmptyState title="Em construção" />
    </>
  );
}
