"use client";

import { OpeninaryProvider } from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { can } from "shared/permissions";

import { ActiveBucketProvider, inBucket, useActiveBucket } from "@/components/active-bucket";
import { useRole } from "@/lib/auth-client";

/**
 * OpeninaryProvider with the session's role applied: a viewer gets the media
 * library read-only (no upload, new folder, rename, move or delete). Writable
 * until the role is known, since nearly everyone can write and the API refuses
 * a viewer's write anyway; hiding controls only once we know saves everyone
 * else a flash of them appearing.
 *
 * Both base URLs point at the bucket being browsed: /b/{id} for a connected
 * bucket, the root for the default one. The API answers its instance routes
 * (onboarding, keys, buckets...) under /b/{id} as well.
 */
export function WebOpeninaryProvider(props: {
  apiBaseUrl: string;
  transformBaseUrl?: string;
  children: React.ReactNode;
}) {
  return (
    <ActiveBucketProvider>
      <BucketScopedProvider {...props} />
    </ActiveBucketProvider>
  );
}

function BucketScopedProvider({
  apiBaseUrl,
  transformBaseUrl,
  children,
}: {
  apiBaseUrl: string;
  transformBaseUrl?: string;
  children: React.ReactNode;
}) {
  const role = useRole();
  const readOnly = role !== undefined && !can(role, "media:write");
  const { bucketId } = useActiveBucket();
  const transformsDisabled = useQuery({
    queryKey: ["openinary", "transforms-disabled", apiBaseUrl],
    queryFn: async () => {
      const res = await fetch(`${apiBaseUrl}/config/server`, { credentials: "include" });
      return res.ok ? !!(await res.json()).data?.transformsDisabled : false;
    },
    staleTime: Number.POSITIVE_INFINITY,
    enabled: role !== undefined,
  }).data;

  return (
    <OpeninaryProvider
      apiBaseUrl={inBucket(apiBaseUrl, bucketId)}
      // Same default as the provider's (the API base without "/api"), taken
      // before the bucket is appended.
      transformBaseUrl={inBucket(transformBaseUrl ?? apiBaseUrl.replace(/\/api\/?$/, ""), bucketId)}
      readOnly={readOnly}
      transformsDisabled={transformsDisabled ?? false}
    >
      {children}
    </OpeninaryProvider>
  );
}
