export const ARRIVE_KEY = "compass:arrive";
export const ATTEMPT_KEY = "compass:attempts";
export const RETRY_KEY = "compass:retries";

/** Runs before first paint so a completed sign-in opens out of the dial. */
export const arrivalScript = `(function(){try{var s=sessionStorage;if(location.pathname==="/login"||!s.getItem("${ARRIVE_KEY}"))return;s.removeItem("${ARRIVE_KEY}");s.removeItem("${ATTEMPT_KEY}");s.removeItem("${RETRY_KEY}");var d=document.documentElement;d.setAttribute("data-arrive","");setTimeout(function(){d.removeAttribute("data-arrive")},900)}catch(e){}})();`;
