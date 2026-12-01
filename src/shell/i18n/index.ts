import { setLocale } from '../../lib/format';
import { en, type Strings } from './en';

/** v1 ships English only (F8.1); PT plugs in here as `pt: Strings`. */
export const t: Strings = en;
setLocale(t.locale);
