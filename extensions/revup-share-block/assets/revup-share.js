(function () {
  function getCookie(name) {
    var parts = document.cookie.split("; ");
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].indexOf(name + "=") === 0) {
        return parts[i].split("=")[1] || "";
      }
    }
    return "";
  }

  function getToken() {
    var token = getCookie("revup_share");
    return token ? decodeURIComponent(token) : "";
  }

  var originalFetch = window.fetch;

  function syncCartAttribute(token) {
    if (!token) return;
    originalFetch("/cart/update.js", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attributes: { _revup_share_token: token },
      }),
    }).catch(function () {});
  }

  // Save ?revup_ref=<token> to cookie and cart attributes
  (function captureReferralToken() {
    try {
      var params = new URLSearchParams(window.location.search);
      var refToken = params.get("revup_ref");
      if (!refToken) return;

      var maxAge = 60 * 60 * 24 * 30;
      document.cookie =
        "revup_share=" +
        encodeURIComponent(refToken) +
        "; path=/; max-age=" +
        maxAge +
        "; SameSite=Lax";

      syncCartAttribute(refToken);
    } catch (e) {
      console.error("Failed to capture revup_ref token", e);
    }
  })();

  function getHeader(headers, name) {
    if (!headers) return "";
    if (typeof headers.get === "function") return headers.get(name) || "";
    return headers[name] || headers[name.toLowerCase()] || "";
  }

  window.fetch = function () {
    var args = Array.prototype.slice.call(arguments);
    var input = args[0];
    var options = args[1];
    var url = typeof input === "string" ? input : (input && input.url) || "";

    if (url.indexOf("/cart/add") !== -1) {
      var token = getToken();
      if (token) {
        syncCartAttribute(token);
        try {
          if (options && options.body) {
            if (options.body instanceof FormData) {
              if (!options.body.has("properties[_revup_share_token]")) {
                options.body.append("properties[_revup_share_token]", token);
              }
            } else if (typeof options.body === "string") {
              var contentType = getHeader(options.headers, "Content-Type");
              var trimmed = options.body.trim();
              if (
                contentType.indexOf("application/json") !== -1 ||
                trimmed.indexOf("{") === 0
              ) {
                var data = JSON.parse(options.body);
                if (data.items) {
                  for (var i = 0; i < data.items.length; i++) {
                    data.items[i].properties = data.items[i].properties || {};
                    data.items[i].properties._revup_share_token =
                      data.items[i].properties._revup_share_token || token;
                  }
                } else {
                  data.properties = data.properties || {};
                  data.properties._revup_share_token =
                    data.properties._revup_share_token || token;
                }
                options.body = JSON.stringify(data);
              } else {
                var params = new URLSearchParams(options.body);
                if (!params.has("properties[_revup_share_token]")) {
                  params.append("properties[_revup_share_token]", token);
                  options.body = params.toString();
                }
              }
            }
          }
        } catch (e) {
          console.error("Failed to inject revup share token into fetch", e);
        }
      }
    }
    return originalFetch.apply(this, args);
  };

  // Intercept standard XMLHttpRequest send for AJAX cart adds
  var originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this._url = url;
    return originalOpen.apply(this, arguments);
  };

  var originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (body) {
    var token = getToken();
    if (
      token &&
      typeof this._url === "string" &&
      this._url.indexOf("/cart/add") !== -1 &&
      body
    ) {
      try {
        if (body instanceof FormData) {
          if (!body.has("properties[_revup_share_token]")) {
            body.append("properties[_revup_share_token]", token);
          }
        } else if (typeof body === "string") {
          if (body.trim().indexOf("{") === 0) {
            var data = JSON.parse(body);
            if (data.items) {
              for (var i = 0; i < data.items.length; i++) {
                data.items[i].properties = data.items[i].properties || {};
                data.items[i].properties._revup_share_token =
                  data.items[i].properties._revup_share_token || token;
              }
            } else {
              data.properties = data.properties || {};
              data.properties._revup_share_token =
                data.properties._revup_share_token || token;
            }
            body = JSON.stringify(data);
          } else {
            var params = new URLSearchParams(body);
            if (!params.has("properties[_revup_share_token]")) {
              params.append("properties[_revup_share_token]", token);
              body = params.toString();
            }
          }
        }
      } catch (e) {
        console.error("Failed to inject revup share token into XHR request", e);
      }
    }
    return originalSend.call(this, body);
  };

  // Resolve the currently selected variant ID across Dawn, Horizon, and standard themes
  function getSelectedVariantId() {
    var urlVariant = new URLSearchParams(window.location.search).get("variant");
    if (urlVariant) return urlVariant;

    var idInput =
      document.querySelector("product-form-component [name='id']") ||
      document.querySelector("product-form [name='id']") ||
      document.querySelector("form[action*='/cart/add'] [name='id']") ||
      document.querySelector("input[name='id']");
    if (idInput && idInput.value) return idInput.value;

    if (
      window.ShopifyAnalytics &&
      window.ShopifyAnalytics.meta &&
      window.ShopifyAnalytics.meta.selectedVariantId
    ) {
      return String(window.ShopifyAnalytics.meta.selectedVariantId);
    }

    var scripts = document.querySelectorAll("script[type='application/json']");
    for (var i = 0; i < scripts.length; i++) {
      try {
        var parsed = JSON.parse(scripts[i].textContent || "");
        if (parsed && parsed.id && String(parsed.id).length >= 10) {
          return String(parsed.id);
        }
        if (Array.isArray(parsed) && parsed[0] && parsed[0].id) {
          return String(parsed[0].id);
        }
      } catch (e) {}
    }
    return "";
  }

  function getSelectedQuantity() {
    var qtyInput =
      document.querySelector("product-form-component [name='quantity']") ||
      document.querySelector("quantity-input [name='quantity']") ||
      document.querySelector("input[name='quantity']");
    var qty = qtyInput ? Number(qtyInput.value) : 1;
    return qty > 0 ? qty : 1;
  }

  function findBuyNowTargets() {
    var targets = Array.prototype.slice.call(
      document.querySelectorAll(
        "shopify-accelerated-checkout, shopify-payment-button, .shopify-payment-button, [data-shopify='payment-button']",
      ),
    );
    if (targets.length > 0) return targets;

    var buttons = document.querySelectorAll("button, [role='button']");
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      if (b.classList.contains("revup-buy-now-btn")) continue;
      var label = (b.textContent || "").trim().toLowerCase();
      if (label === "buy it now" || label === "buy now") {
        targets.push(b);
      }
    }
    return targets;
  }

  // Replace Shopify's dynamic checkout with a token-preserving Buy It Now button when referred
  function setupReferredBuyNow() {
    var token = getToken();
    if (!token) return;

    if (!document.getElementById("revup-hide-native-buy-now")) {
      var style = document.createElement("style");
      style.id = "revup-hide-native-buy-now";
      style.textContent =
        "shopify-accelerated-checkout, shopify-payment-button, .shopify-payment-button, [data-shopify='payment-button'] { display: none !important; }";
      document.head.appendChild(style);
    }

    var containers = findBuyNowTargets();

    for (var i = 0; i < containers.length; i++) {
      var container = containers[i];
      if (container.dataset.revupBuyNowBound === "1") continue;
      container.dataset.revupBuyNowBound = "1";

      container.style.display = "none";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Buy it now";
      btn.className =
        "button button--primary button--full-width revup-buy-now-btn";
      btn.style.cssText =
        "width:100%;margin-top:8px;padding:14px 20px;font-weight:600;cursor:pointer;";

      btn.addEventListener("click", async function () {
        var activeToken = getToken();
        var variantId = getSelectedVariantId();
        var quantity = getSelectedQuantity();

        if (!variantId) {
          var handleMatch = window.location.pathname.match(
            /\/products\/([^/?#]+)/,
          );
          if (handleMatch && handleMatch[1]) {
            try {
              var prodRes = await originalFetch(
                "/products/" + handleMatch[1] + ".js",
              );
              var prodJson = await prodRes.json();
              if (prodJson && prodJson.variants && prodJson.variants[0]) {
                variantId = String(prodJson.variants[0].id);
              }
            } catch (e) {}
          }
        }

        console.log("[REVUP BUY NOW]", {
          activeToken: activeToken,
          variantId: variantId,
          quantity: quantity,
        });

        if (!variantId) {
          alert("Could not detect product variant. Please use Add to cart.");
          return;
        }

        btn.disabled = true;
        btn.textContent = "Redirecting to checkout...";

        try {
          await originalFetch("/cart/clear.js", { method: "POST" });
          await originalFetch("/cart/add.js", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: [
                {
                  id: Number(variantId),
                  quantity: quantity,
                  properties: { _revup_share_token: activeToken },
                },
              ],
            }),
          });
          await originalFetch("/cart/update.js", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              attributes: { _revup_share_token: activeToken },
            }),
          });
          window.location.href = "/checkout";
        } catch (err) {
          window.location.href =
            "/cart/" +
            encodeURIComponent(variantId) +
            ":" +
            encodeURIComponent(quantity) +
            "?attributes[_revup_share_token]=" +
            encodeURIComponent(activeToken);
        }
      });

      container.parentNode.insertBefore(btn, container.nextSibling);
    }
  }

  // Share button click handlers
  document.addEventListener("click", async function (event) {
    var shareButton = event.target.closest(".revup-share-button");
    var copyButton = event.target.closest(".revup-copy-link");

    if (shareButton) {
      var block = shareButton.closest(".revup-share-block");
      var form = new FormData();
      form.append("customer_id", block.dataset.customerId || "");
      form.append("product_gid", block.dataset.productGid || "");
      form.append("product_handle", block.dataset.productHandle || "");
      form.append("product_title", block.dataset.productTitle || "");
      form.append(
        "product_description",
        block.dataset.productDescription || "",
      );
      form.append("parent_token", getToken());

      var response = await fetch("/apps/revup/share", {
        method: "POST",
        headers: {
          "ngrok-skip-browser-warning": "1",
        },
        body: form,
      });
      var payload = await response.json();

      if (!payload.ok) {
        block.querySelector(".revup-share-message").textContent =
          payload.message || "Could not create share link.";
        return;
      }

      var fullLink = window.location.origin + payload.url;
      var shareText = [payload.title, payload.description, fullLink]
        .filter(Boolean)
        .join("\n");
      block.querySelector(".revup-share-link").value = fullLink;
      block.querySelector(".revup-whatsapp").href =
        "https://api.whatsapp.com/send?text=" + encodeURIComponent(shareText);
      block.querySelector(".revup-facebook").href =
        "https://www.facebook.com/sharer/sharer.php?u=" +
        encodeURIComponent(fullLink);
      block.querySelector(".revup-share-result").hidden = false;
      block.querySelector(".revup-share-message").textContent =
        "Share link ready.";
    }

    if (copyButton) {
      var input = copyButton
        .closest(".revup-share-result")
        .querySelector(".revup-share-link");
      input.select();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(input.value);
      } else {
        document.execCommand("copy");
      }
      var origText = copyButton.textContent;
      copyButton.textContent = "Copied!";
      setTimeout(function () {
        copyButton.textContent = origText;
      }, 2000);
    }
  });

  // Intercept standard form submits
  document.addEventListener(
    "submit",
    function (event) {
      var form = event.target;
      if (!form.matches('form[action*="/cart/add"]')) {
        return;
      }

      var token = getToken();
      if (
        !token ||
        form.querySelector('[name="properties[_revup_share_token]"]')
      ) {
        return;
      }

      var input = document.createElement("input");
      input.type = "hidden";
      input.name = "properties[_revup_share_token]";
      input.value = token;
      form.appendChild(input);
    },
    true,
  );

  // Initialize block visibility based on product configuration status
  async function init() {
    var blocks = document.querySelectorAll(".revup-share-block");
    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      var productGid = block.dataset.productGid || "";

      if (!productGid) {
        continue;
      }

      try {
        var form = new FormData();
        form.append("product_gid", productGid);

        var response = await fetch("/apps/revup/product-status", {
          method: "POST",
          headers: {
            "ngrok-skip-browser-warning": "1",
          },
          body: form,
        });
        var payload = await response.json();

        if (payload.isRevup) {
          block.hidden = false;
          block.style.display = "block";
        } else {
          block.hidden = true;
          block.style.display = "none";
        }
      } catch (error) {
        block.hidden = true;
        block.style.display = "none";
      }
    }
  }

  function start() {
    init();
    setupReferredBuyNow();

    if (typeof MutationObserver !== "undefined" && document.body) {
      var observer = new MutationObserver(function () {
        setupReferredBuyNow();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
