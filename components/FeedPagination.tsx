import type { usePostFeed } from "@/lib/usePostFeed";

type Props = Pick<ReturnType<typeof usePostFeed>, "data" | "loadMore" | "reload">;

export default function FeedPagination({ data, loadMore, reload }: Props) {
  if (!data.next && !data.error) return null;

  const loading = data.status === "loadingMore";
  return (
    <div className="flex flex-col items-center gap-2">
      {data.error && <p role="alert" className="text-sm text-body">{data.error}</p>}
      <button
        type="button"
        disabled={loading}
        onClick={data.next ? loadMore : reload}
        className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-heading disabled:opacity-50"
      >
        {loading ? "Loading more posts…" : data.error ? "Retry loading posts" : "Load more posts"}
      </button>
    </div>
  );
}
