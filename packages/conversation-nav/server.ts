import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { EditingBindingsPreference, NavigationPreference, PromptHistoryPreference } from "./preferences.ts";

export default defineFacet((_host, self) => {
	// Declarative, resource-only CSP extension: the blobs of locally uploaded videos.
	// Script, connection, frame, worker and form policies are unchanged. Existing pages need a reload.
	self.contribute(Http, { csp: { "media-src": ["blob:"] } });
	self.contribute(Preferences, [NavigationPreference, PromptHistoryPreference, EditingBindingsPreference]);
});
