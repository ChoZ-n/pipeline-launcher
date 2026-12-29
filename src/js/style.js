// The style menu at the top. src/theme.css holds the five styles; this device remembers the pick.
{
  const root = document.documentElement, pick = document.getElementById("style-pick");
  let style = "prism";
  try { const v = localStorage.getItem("pv-style"); if ([...pick.options].some((o) => o.value === v)) style = v; } catch (e) { console.warn("The style pick could not be read:", e.message); }
  const paint = () => { root.dataset.theme = pick.value = style; };
  pick.addEventListener("change", () => { style = pick.value; try { localStorage.setItem("pv-style", style); } catch (e) { console.warn("The style pick is not saved:", e.message); } paint(); });
  // claude.ai may set its own light or dark on the root. This page is dark only.
  new MutationObserver(() => { if (root.dataset.theme !== style) root.dataset.theme = style; }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  paint();
}
