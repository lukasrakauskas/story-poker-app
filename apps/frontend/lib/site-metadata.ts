import type { Metadata } from "next";

export const PRODUCTION_ORIGIN = "https://story-poker.rake.lt";
export const SOCIAL_IMAGE_PATH = "/og";
export const POKER_TITLE = "Story Poker";
export const POKER_DESCRIPTION = "Create or join a planning room";
export const RETROSPECTIVE_TITLE = "Retrospective | Story Poker";
export const RETROSPECTIVE_DESCRIPTION =
  "Reflect together, choose priorities, and leave with clear actions. Rooms expire after two hours.";

type SiteEnvironment = {
  NODE_ENV?: string;
  PORT?: string;
  SITE_ORIGIN?: string;
};

export function getSiteOrigin(environment: SiteEnvironment = process.env) {
  const configuredOrigin = environment.SITE_ORIGIN?.trim();
  if (configuredOrigin) {
    const url = new URL(configuredOrigin);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      throw new Error(
        "SITE_ORIGIN must be an HTTP(S) origin without credentials"
      );
    }
    return new URL(url.origin);
  }

  if (environment.NODE_ENV === "production") {
    return new URL(PRODUCTION_ORIGIN);
  }

  const port = /^\d+$/.test(environment.PORT ?? "") ? environment.PORT : "3000";
  return new URL(`http://localhost:${port}`);
}

export function createRootMetadata(metadataBase: URL): Metadata {
  return {
    metadataBase,
    title: POKER_TITLE,
    description: "Create a planning room",
    ...createSocialMetadata(POKER_TITLE, POKER_DESCRIPTION, "/"),
  };
}

export function createRetrospectiveMetadata(path = "/retro"): Metadata {
  return {
    title: RETROSPECTIVE_TITLE,
    description: RETROSPECTIVE_DESCRIPTION,
    ...createSocialMetadata(
      RETROSPECTIVE_TITLE,
      RETROSPECTIVE_DESCRIPTION,
      path
    ),
  };
}

export type SocialRoomKind = "poker" | "retro";

export function roomSocialPath(kind: string | null, code: string | null) {
  if (
    (kind !== "poker" && kind !== "retro") ||
    !code ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(code)
  ) {
    return null;
  }
  return kind === "retro" ? `/retro/${code}` : `/${code}`;
}

export function createRoomMetadata(
  kind: SocialRoomKind,
  code: string
): Metadata {
  const path = roomSocialPath(kind, code);
  const title = kind === "retro" ? RETROSPECTIVE_TITLE : POKER_TITLE;
  const description =
    kind === "retro" ? RETROSPECTIVE_DESCRIPTION : "Join a planning room";
  const image = path
    ? `${SOCIAL_IMAGE_PATH}?${new URLSearchParams({ kind, room: code })}`
    : SOCIAL_IMAGE_PATH;
  return {
    title,
    description,
    ...(path && { alternates: { canonical: path } }),
    ...createSocialMetadata(title, description, path ?? "/", image),
  };
}

function createSocialMetadata(
  title: string,
  description: string,
  url: string,
  image = SOCIAL_IMAGE_PATH
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      url,
      title,
      description,
      siteName: POKER_TITLE,
      images: [
        {
          url: image,
          alt:
            image === SOCIAL_IMAGE_PATH
              ? "Story Poker"
              : "Scan to join the room",
        },
      ],
    },
    twitter: {
      title,
      description,
      card: "summary_large_image",
      images: [
        {
          url: image,
          alt:
            image === SOCIAL_IMAGE_PATH
              ? "Story Poker"
              : "Scan to join the room",
        },
      ],
    },
  };
}
