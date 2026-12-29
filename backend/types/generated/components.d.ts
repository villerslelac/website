import type { Schema, Struct } from '@strapi/strapi';

export interface MenuItem extends Struct.ComponentSchema {
  collectionName: 'components_menu_items';
  info: {
    displayName: 'Item';
  };
  attributes: {
    label: Schema.Attribute.String & Schema.Attribute.Required;
    link: Schema.Attribute.String & Schema.Attribute.Required;
    subitems: Schema.Attribute.Component<'menu.subitem', true>;
  };
}

export interface MenuSubitem extends Struct.ComponentSchema {
  collectionName: 'components_menu_subitems';
  info: {
    displayName: 'Subitem';
  };
  attributes: {
    label: Schema.Attribute.String & Schema.Attribute.Required;
    link: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface PoiExternalLinks extends Struct.ComponentSchema {
  collectionName: 'components_poi_external_links';
  info: {
    displayName: 'Lien externe';
  };
  attributes: {
    link: Schema.Attribute.String & Schema.Attribute.Required;
    name: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ComponentSchemas {
      'menu.item': MenuItem;
      'menu.subitem': MenuSubitem;
      'poi.external-links': PoiExternalLinks;
    }
  }
}
