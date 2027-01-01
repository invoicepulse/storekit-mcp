import { env } from 'cloudflare:workers';
import { getConfig } from '../../config';
import { DESIGNS, resolveDesignId } from '../design/designs';
import { CACHE_TAG } from '../cache/tags';
import { getMediaByKey, setLogoFromMedia } from '../media/db';
import { getStoreCurrency, setStoreCurrency } from '../currency/store';
import { mediaUrl } from '../media/url';
import { catalogIsOrphaned } from '../navigation/db';
import { getPage } from '../pages/db';
import { defaultMethod, enabledMethods, isMethodAvailable, type PaymentMethod } from '../payments';
import { getProduct } from '../products/db';
import { onDemandImageDeliveryAvailable } from '../products/image';
import { SECRET_NAMES } from '../secrets/store';
import { shippingRatesNeedReview } from '../shipping/settings';
import {
  emailConfigured,
  featureAvailability,
  semanticSearchAvailable,
  turnstileConfigured,
} from '../settings/availability';
import { runtimeCapabilities } from '../settings/capabilities';
import { getStoreSettings, setSettings, type SettingChange, type StoreSettings } from '../settings/db';
import { parseHomeTarget } from '../settings/home';
import * as updates from '../settings/update';
import { findMedia } from './find';
import {
  OperatorError,
  publicIdOf,
  storeLink,
  type OperationContext,
  type Operations,
} from './operation';

const PAYMENT_METHODS: PaymentMethod[] = ['stripe', 'lightning', 'opennode', 'demo'];

/** The home page as its public ID, plus whether shoppers can see it. */
async function homeTarget(settings: StoreSettings) {
  const target = parseHomeTarget(settings.homePage);
  if (target.kind === 'products') return { choice: 'catalog', visible: true };
  if (target.kind === 'showcase') return { choice: 'showcase', visible: true };
  if (target.kind === 'page') {
    const page = await getPage(env.DB, target.id);
    return page && { choice: publicIdOf(page), visible: page.published === 1 };
  }
  const product = await getProduct(env.DB, target.id);
  return product && { choice: publicIdOf(product), visible: product.active === 1 };
}

/**
 * Everything the assistant may know, built field by field. StoreSettings holds
 * things it must never see (an old plain-text webhook secret, node addresses that
 * can carry a password), so it is never spread or passed on whole.
 */
async function describe(context: OperationContext) {
  const settings = await getStoreSettings(env.DB);
  const cfg = getConfig();
  const capabilities = runtimeCapabilities();
  const [home, logo, catalogHidden] = await Promise.all([
    homeTarget(settings),
    settings.logoImageKey ? getMediaByKey(env.DB, settings.logoImageKey) : null,
    catalogIsOrphaned(env.DB, settings.homePage),
  ]);

  const features = {
    cart_enabled: settings.cartEnabled,
    buy_now_enabled: settings.buyNowEnabled,
    discounts_enabled: settings.discountsEnabled ?? cfg.discounts.enabled,
    tax_enabled: settings.taxEnabled ?? cfg.tax.enabled,
    accounts_enabled: settings.accountsEnabled ?? cfg.features.accounts,
    image_optimize: settings.imageOptimize ?? cfg.images.optimizeOnUpload,
  };
  const unavailable: Record<string, string> = {};
  for (const key of updates.FEATURES) {
    const { available, reason } = featureAvailability(key, settings, capabilities);
    if (!available && reason) unavailable[key] = reason;
  }
  if (!semanticSearchAvailable(capabilities)) {
    unavailable.search_provider = 'semantic needs the AI and VECTORIZE bindings';
  }
  if (!onDemandImageDeliveryAvailable(cfg.images.baseUrl)) {
    unavailable.image_delivery = 'cloudflare needs an HTTPS image domain (IMAGE_BASE_URL)';
  }

  const warnings: string[] = [];
  if (!settings.setupComplete) {
    warnings.push('First-time setup is not finished, so shoppers cannot see the store. Finish it at /admin/setup.');
  }
  if (!home?.visible) {
    warnings.push('The chosen home page is hidden or gone, so shoppers see the product list there instead.');
  }
  if (catalogHidden) {
    warnings.push('No menu links to the product list, and the home page shows something else. Add it with add_menu_item, type "catalog".');
  }

  const live = enabledMethods(settings, capabilities.vault);
  return {
    url: context.storeUrl,
    currency: settings.currency,
    designs: DESIGNS.map(({ id, name, description }) => ({ id, name, description })),
    setup_complete: settings.setupComplete,
    // The names update_store_settings takes.
    settings: {
      store_name: settings.storeName ?? cfg.storeName,
      time_zone: settings.timeZone ?? cfg.timeZone,
      weight_unit: settings.weightUnit,
      design: resolveDesignId(settings.design),
      logo_media_id: logo ? publicIdOf(logo) : null,
      home_page: home?.choice ?? 'catalog',
      announcement: settings.announcement,
      announcement_link: settings.announcementHref,
      ...features,
      image_delivery: settings.imageDelivery,
      search_provider:
        (settings.searchProvider ?? cfg.search.provider) === 'vector' ? 'semantic' : 'keyword',
    },
    logo_url: logo ? storeLink(context, mediaUrl(logo.image_key, cfg.images.baseUrl)) : null,
    unavailable,
    set_in_admin: {
      payments: {
        default_method: defaultMethod(settings),
        methods: PAYMENT_METHODS.map((method) => ({
          method,
          configured: isMethodAvailable(method, settings, capabilities.vault),
          enabled: live.includes(method),
        })),
      },
      email: {
        provider: settings.emailProvider,
        from: settings.emailFrom ?? cfg.email.from,
        working: emailConfigured(settings, capabilities),
        order_alerts: Boolean(settings.emailNotifyTo ?? cfg.email.notifyTo),
      },
      bot_protection: settings.turnstileEnabled && turnstileConfigured(settings, capabilities),
      // Whether each key is saved. Never the key, and never what it is stored as.
      keys_saved: Object.fromEntries(
        SECRET_NAMES.map((name) => [name, settings.configuredSecrets.includes(name)]),
      ),
    },
    warnings,
  };
}

export const settingsOperations: Operations<
  'get_store_settings' | 'set_store_currency' | 'update_store_settings'
> = {
  async get_store_settings(_input, context) {
    return { data: await describe(context) };
  },

  async set_store_currency(input) {
    const previous = await getStoreCurrency(env.DB);
    const result = await setStoreCurrency(env.DB, input.currency);
    if (!result.ok) throw new OperatorError(result.message);

    let message = result.changed
      ? `Currency changed from ${previous.toUpperCase()} to ${result.currency.toUpperCase()}.`
      : `Store currency is already ${result.currency.toUpperCase()}; nothing changed.`;
    if (result.changed) {
      const { shippingConfig } = await getStoreSettings(env.DB);
      if (shippingRatesNeedReview(shippingConfig)) {
        message +=
          ' Shipping rates kept the same numbers, not their converted value. Check them with get_shipping.';
      }
    }
    return {
      data: {
        previous_currency: previous,
        currency: result.currency,
        changed: result.changed,
        message,
      },
      purge: result.changed ? [CACHE_TAG.shell, CACHE_TAG.catalog] : undefined,
    };
  },

  async update_store_settings(input, context) {
    if (Object.values(input).every((value) => value === undefined)) {
      throw new OperatorError('Pass at least one setting to change.');
    }

    // Check every choice before saving any, so one bad value saves nothing.
    const changes: SettingChange[] = [];
    const problems: string[] = [];
    const take = (name: string, check: updates.SettingCheck) => {
      if ('error' in check) problems.push(`${name}: ${check.error}`);
      else changes.push(...check.changes);
    };

    if (input.store_name !== undefined) take('store_name', updates.storeName(input.store_name ?? ''));
    if (input.time_zone !== undefined) take('time_zone', updates.timeZone(input.time_zone));
    if (input.weight_unit !== undefined) take('weight_unit', updates.weightUnit(input.weight_unit));
    if (input.design !== undefined) take('design', updates.design(input.design));
    if (input.home_page !== undefined) {
      // Admin's selector says which kind it is; here the ID's own prefix does.
      const choice = input.home_page.trim();
      const kind = choice.toLowerCase().startsWith('page_') ? 'page' : 'product';
      const target =
        choice === 'catalog' ? '' : choice === 'showcase' ? 'showcase' : `${kind}:${choice}`;
      take('home_page', await updates.homePage(env.DB, target));
    }
    if (input.announcement !== undefined || input.announcement_link !== undefined) {
      // The two are saved together, so carry over the one that was not passed.
      const current = await getStoreSettings(env.DB);
      const text = input.announcement === undefined ? current.announcement : input.announcement;
      const link =
        input.announcement_link === undefined ? current.announcementHref : input.announcement_link;
      if (link && !text?.trim() && input.announcement_link) {
        problems.push('announcement_link: There is no announcement to link. Pass announcement too.');
      } else {
        take('announcement', updates.announcement(text ?? '', link ?? ''));
      }
    }
    for (const key of updates.FEATURES) {
      const on = input[key];
      if (on !== undefined) take(key, await updates.feature(env.DB, key, on));
    }
    if (input.image_delivery !== undefined) {
      take('image_delivery', updates.imageDelivery(input.image_delivery));
    }
    if (input.search_provider !== undefined) {
      take('search_provider', updates.searchProvider(input.search_provider === 'semantic' ? 'vector' : 'fts'));
    }
    const logo = input.logo_media_id ? await findMedia(input.logo_media_id) : null;
    if (input.logo_media_id === null) changes.push(['logo_image_key', '']);

    if (problems.length > 0) {
      throw new OperatorError(`Nothing was saved.\n${problems.join('\n')}`);
    }

    // The logo first: it is the one write that can still be refused, if the image was
    // deleted a moment ago.
    if (logo && !(await setLogoFromMedia(env.DB, logo.image_key))) {
      throw new OperatorError('Nothing was saved. That image is no longer in the media library.');
    }
    await setSettings(env.DB, changes);
    return { data: await describe(context), purge: [CACHE_TAG.shell, CACHE_TAG.catalog] };
  },
};
