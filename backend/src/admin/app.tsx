import type { StrapiApp } from '@strapi/strapi/admin';
import { Avatar } from '@strapi/design-system';

export default {
  config: {
    locales: [
      'fr',
    ],
  },
  bootstrap(app: StrapiApp) {
    // Customizes the featuredImage column in the Post collection list view,
    // replacing the default circular thumbnail with a rectangular Open Graph-style preview.
    app.registerHook(
      'Admin/CM/pages/ListView/inject-column-in-table',
      ({ displayedHeaders, layout }) => {
        const updatedHeaders = displayedHeaders.map((header) => {
          if (header.name !== 'featuredImage' && header.name !== 'cover') {
            return header;
          }
          return {
            ...header,
            cellFormatter: (document, _currentHeader, context) => {
              const image = document.featuredImage || document.cover;
              if (!image?.url) {
                return '—';
              }
              const mediaURL = image.url;
              const mediaLabel = image.alternativeText || image.name || undefined;
              if (context.model === 'api::post.post') {
                return (
                  <img
                    src={image.formats?.og_image?.url || mediaURL}
                    alt={mediaLabel}
                    style={{
                      width: '120px',
                      minWidth: '60px',
                      height: 'auto',
                      objectFit: 'cover',
                      borderRadius: '4px',
                      display: 'block',
                      aspectRatio: '120 / 63',
                    }}
                  />
                );
              }
              if (context.model === 'api::event.event') {
                return (
                  <img
                    src={image.formats?.poster?.url || mediaURL}
                    alt={mediaLabel}
                    style={{
                      width: '50px',
                      minWidth: '70px',
                      height: 'auto',
                      objectFit: 'cover',
                      borderRadius: '4px',
                      display: 'block',
                      aspectRatio: '1000 / 1414',
                    }}
                  />
                );
              }
              if (context.model === 'api::bulletin.bulletin') {
                return (
                  <img
                    src={image.formats?.cover?.url || mediaURL}
                    alt={mediaLabel}
                    style={{
                      width: '50px',
                      minWidth: '70px',
                      height: 'auto',
                      objectFit: 'cover',
                      borderRadius: '4px',
                      display: 'block',
                      aspectRatio: '1000 / 1414',
                    }}
                  />
                );
              }
              return (
                <Avatar.Item
                  src={mediaURL}
                  alt={mediaLabel}
                  fallback={mediaLabel}
                  preview
                />
              );
            },
          };
        });
        return {
          displayedHeaders: updatedHeaders,
          layout,
        };
      }
    );
  },
};
