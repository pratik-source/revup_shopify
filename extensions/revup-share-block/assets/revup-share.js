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

  // Save ?revup_ref=<token> to cookie (for multi-level re-sharing) and cart attributes (for checkout)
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
