import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const works = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/works" }),
  schema: z.object({
    title: z.string(),
    client: z.string(),
    category: z.array(z.string()),
    period: z.string(),
    role: z.string(),
    hideDetailMeta: z.boolean().optional(),
    videoShowcase: z
      .array(
        z.object({
          title: z.string(),
          desc: z.string(),
          url: z.string(),
        }),
      )
      .optional(),
    featured: z.boolean().default(false),
    order: z.number().optional(),
    coverImage: z.string().optional(),
    summary: z.string().optional(),
    kpis: z
      .array(
        z.object({
          label: z.string(),
          value: z.string(),
          growth: z.string().optional(),
        }),
      )
      .default([]),
    mediaLayout: z.enum(["default", "featured-left"]).optional(),
    mediaImageFit: z.enum(["cover", "contain"]).optional(),
    mediaColumns: z.number().optional(),
    campaignMediaLayout: z.enum(["default", "featured-left"]).optional(),
    campaignMedia: z
      .array(
        z.object({
          type: z.enum(["image", "youtube"]),
          src: z.string(),
          caption: z.string().optional(),
          fit: z.enum(["cover", "contain", "original"]).optional(),
        }),
      )
      .optional(),
    setGallery: z
      .array(z.object({ src: z.string(), alt: z.string().optional() }))
      .optional(),
    tools: z.array(z.string()).default([]),
    partners: z.array(z.string()).default([]),
    media: z
      .array(
        z.object({
          type: z.enum(["image", "youtube"]),
          src: z.string(),
          caption: z.string().optional(),
          fit: z.enum(["cover", "contain", "original"]).optional(),
          url: z.string().optional(),
        }),
      )
      .default([]),
  }),
});

export const collections = { works };
