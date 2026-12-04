;(function () {
  'use strict'

  var LIBRARY_URL = 'https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js'
  var tokenNode = document.querySelector('meta[name="docs-mixpanel-token"]')
  var token = tokenNode && tokenNode.getAttribute('content')

  if (!token) return
  if (!document.documentElement.classList.contains('component-savanna')) return
  if (!onDocsSite()) return

  function onDocsSite () {
    var host = window.location.hostname
    var path = window.location.pathname || ''
    var docsHost = host === 'tigergraph.com' || host === 'www.tigergraph.com'
    var docsPath = path === '/docs' || path.indexOf('/docs/') === 0
    return docsHost && docsPath
  }

  var page = {}
  var pageNode = document.getElementById('docs-analytics')
  if (pageNode) {
    try {
      page = JSON.parse(pageNode.textContent) || {}
    } catch (ignore) {
      page = {}
    }
  }

  var booted = false
  var active = false
  var engagedSent = false
  var visibleMs = 0
  var visibleSince = null
  var maxScroll = 0

  function installStub () {
    if (window.mixpanel && window.mixpanel.__SV) return
    var stub = window.mixpanel || []
    window.mixpanel = stub
    if (stub.__SV) return
    stub._i = []
    stub.init = function (token, config, name) {
      function register (target, methodPath) {
        var parts = methodPath.split('.')
        var method = methodPath
        if (parts.length === 2) {
          target = target[parts[0]]
          method = parts[1]
        }
        target[method] = function () {
          target.push([method].concat(Array.prototype.slice.call(arguments, 0)))
        }
      }
      var instance = stub
      var libName = name
      if (typeof libName !== 'undefined') instance = stub[libName] = []
      else libName = 'mixpanel'
      instance.people = instance.people || []
      instance.toString = function (isPeople) {
        var label = 'mixpanel'
        if (libName !== 'mixpanel') label += '.' + libName
        if (!isPeople) label += ' (stub)'
        return label
      }
      instance.people.toString = function () {
        return instance.toString(1) + '.people (stub)'
      }
      var methods = [
        'disable', 'time_event', 'track', 'track_pageview', 'track_links', 'track_forms',
        'track_with_groups', 'add_group', 'set_group', 'remove_group', 'register',
        'register_once', 'alias', 'unregister', 'identify', 'name_tag', 'set_config', 'reset',
        'opt_in_tracking', 'opt_out_tracking', 'has_opted_in_tracking', 'has_opted_out_tracking',
        'clear_opt_in_out_tracking', 'start_batch_senders', 'people.set', 'people.set_once',
        'people.unset', 'people.increment', 'people.append', 'people.union', 'people.track_charge',
        'people.clear_charges', 'people.delete_user', 'people.remove',
      ]
      for (var i = 0; i < methods.length; i++) register(instance, methods[i])
      var groupMethods = ['set', 'set_once', 'union', 'unset', 'remove', 'delete']
      instance.get_group = function () {
        var group = {}
        var call = ['get_group'].concat(Array.prototype.slice.call(arguments, 0))
        function bind (method) {
          group[method] = function () {
            instance.push([call, [method].concat(Array.prototype.slice.call(arguments, 0))])
          }
        }
        for (var g = 0; g < groupMethods.length; g++) bind(groupMethods[g])
        return group
      }
      stub._i.push([token, config, libName])
    }
    stub.__SV = 1.2
    var script = document.createElement('script')
    script.async = true
    script.src = LIBRARY_URL
    var first = document.getElementsByTagName('script')[0]
    first.parentNode.insertBefore(script, first)
  }

  function boot () {
    installStub()
    window.mixpanel.init(token, {
      autocapture: false,
      track_pageview: false,
      persistence: 'localStorage',
      stop_utm_persistence: true,
      api_host: 'https://api.mixpanel.com',
      debug: false,
    })
    window.mixpanel.register({
      Product: 'TigerGraph Documentation',
      docs_product: 'Savanna',
      environment: 'production',
      event_schema_version: 1,
    })
    active = true
    trackPageView()
    beginEngagement()
  }

  function pageTitle () {
    var title = page.pageTitle || document.title || ''
    var marker = ' :: '
    var at = title.lastIndexOf(marker)
    if (at !== -1) title = title.slice(0, at)
    return title.trim()
  }

  function pageProps () {
    var path = window.location.pathname
    return {
      page_title: pageTitle(),
      page_path: path,
      page_url: page.canonicalUrl || (window.location.origin + path),
      module: page.module || '',
    }
  }

  function track (name, props, options) {
    if (!active || !window.mixpanel) return
    try {
      if (options) window.mixpanel.track(name, props, options)
      else window.mixpanel.track(name, props)
    } catch (ignore) {
      // Ignore.
    }
  }

  function trackPageView () {
    track('documentation_page_viewed', pageProps())
  }

  function bindPageActions () {
    var root = document.querySelector('.page-actions')
    if (!root) return
    root.addEventListener('click', function (event) {
      var node = event.target
      if (!node || !node.closest) return
      var item = node.closest('[data-page-action]')
      if (!item || !root.contains(item)) return
      var action = item.getAttribute('data-page-action')
      if (!action) return
      var props = pageProps()
      props.action = action
      track('documentation_page_action', props)
    }, true)
  }

  function deeplinkClient (href) {
    var url
    try {
      url = new URL(href, window.location.href)
    } catch (ignore) {
      return ''
    }
    if (url.protocol === 'cursor:') return 'cursor'
    if (url.hostname === 'vscode.dev') return 'vscode'
    return ''
  }

  function bindDeeplinks () {
    document.addEventListener('click', function (event) {
      var node = event.target
      if (!node || !node.closest) return
      var link = node.closest('.image.install-badge a')
      if (!link) return
      var client = deeplinkClient(link.getAttribute('href'))
      if (!client) return
      var props = pageProps()
      props.client = client
      track('documentation_deeplink_clicked', props)
    }, true)
  }

  function videoName (video) {
    var src = video.currentSrc || video.getAttribute('src') || ''
    if (!src) return ''
    try {
      src = new URL(src, window.location.href).pathname
    } catch (ignore) {
      // Ignore.
    }
    var name = src.split('/').pop() || ''
    try {
      return decodeURIComponent(name)
    } catch (ignore) {
      return name
    }
  }

  function bindVideo (video) {
    var pauseTimer = null

    function send (action) {
      var name = videoName(video)
      if (!name) return
      var props = pageProps()
      var position = video.currentTime
      props.video = name
      props.action = action
      props.position_seconds = Number.isFinite(position) ? Math.round(position) : 0
      if (Number.isFinite(video.duration)) props.duration_seconds = Math.round(video.duration)
      track('documentation_video_played', props)
    }

    video.addEventListener('play', function () {
      send('play')
    })
    video.addEventListener('pause', function () {
      if (video.ended) return
      if (pauseTimer !== null) window.clearTimeout(pauseTimer)
      pauseTimer = window.setTimeout(function () {
        pauseTimer = null
        if (video.ended) return
        send('pause')
      }, 0)
    })
    video.addEventListener('ended', function () {
      if (pauseTimer !== null) {
        window.clearTimeout(pauseTimer)
        pauseTimer = null
      }
      send('ended')
    })
  }

  function bindVideos () {
    var videos = document.querySelectorAll('.doc .videoblock video')
    Array.prototype.forEach.call(videos, bindVideo)
  }

  function currentScrollPercent () {
    var doc = document.documentElement
    var scrollHeight = doc.scrollHeight || 0
    var clientHeight = doc.clientHeight || 0
    if (scrollHeight <= clientHeight) return 100
    var seen = (window.pageYOffset || doc.scrollTop || 0) + clientHeight
    if (seen >= scrollHeight - 2) return 100
    return Math.min(100, Math.floor((seen / scrollHeight) * 100))
  }

  function scrollDepth (percent) {
    if (percent >= 100) return 100
    if (percent >= 75) return 75
    if (percent >= 50) return 50
    if (percent >= 25) return 25
    return 0
  }

  function sampleScroll () {
    if (!active || engagedSent) return
    var percent = currentScrollPercent()
    if (percent > maxScroll) maxScroll = percent
  }

  function pauseVisible () {
    if (visibleSince === null) return
    visibleMs += Date.now() - visibleSince
    visibleSince = null
  }

  function resumeVisible () {
    if (!active || engagedSent || visibleSince !== null) return
    if (document.visibilityState !== 'visible') return
    visibleSince = Date.now()
  }

  function beginEngagement () {
    engagedSent = false
    visibleMs = 0
    visibleSince = null
    maxScroll = 0
    resumeVisible()
    sampleScroll()
  }

  function sendEngaged () {
    if (!active || engagedSent) return
    pauseVisible()
    sampleScroll()
    engagedSent = true
    var props = pageProps()
    props.time_visible_seconds = Math.round(visibleMs / 1000)
    props.scroll_depth = scrollDepth(maxScroll)
    track('documentation_page_engaged', props, { transport: 'sendBeacon' })
  }

  function bindEngagement () {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') resumeVisible()
      else pauseVisible()
    })
    window.addEventListener('scroll', sampleScroll, { passive: true })
    window.addEventListener('resize', sampleScroll)
    window.addEventListener('pagehide', sendEngaged)
    window.addEventListener('pageshow', function (event) {
      if (!event.persisted || !active) return
      beginEngagement()
    })
  }

  function grant () {
    if (!booted) {
      booted = true
      boot()
      return
    }
    if (active) return
    active = true
    try {
      window.mixpanel.opt_in_tracking()
    } catch (ignore) {
      // Ignore.
    }
    beginEngagement()
  }

  function deny () {
    if (!booted || !active) return
    active = false
    pauseVisible()
    try {
      window.mixpanel.opt_out_tracking()
    } catch (ignore) {
      // Ignore.
    }
  }

  function consentUpdate (entry) {
    if (!entry || entry[0] !== 'consent' || entry[1] !== 'update') return null
    var update = entry[2]
    if (!update || typeof update.analytics_storage !== 'string') return null
    return update.analytics_storage
  }

  function applyConsent (value) {
    if (value === 'granted') grant()
    else if (value === 'denied') deny()
  }

  function scanDataLayer () {
    var updates = window.dataLayer || []
    var latest = null
    for (var i = 0; i < updates.length; i++) {
      var value = consentUpdate(updates[i])
      if (value) latest = value
    }
    if (latest) applyConsent(latest)
  }

  bindPageActions()
  bindDeeplinks()
  bindVideos()
  bindEngagement()
  scanDataLayer()
  var dataLayer = window.dataLayer = window.dataLayer || []
  var originalPush = dataLayer.push
  dataLayer.push = function () {
    var result = originalPush.apply(dataLayer, arguments)
    for (var i = 0; i < arguments.length; i++) applyConsent(consentUpdate(arguments[i]))
    return result
  }
  document.addEventListener('cookieyes_consent_update', function (event) {
    var detail = event.detail || {}
    var accepted = detail.accepted || []
    var rejected = detail.rejected || []
    if (accepted.indexOf('analytics') !== -1) grant()
    else if (rejected.indexOf('analytics') !== -1) deny()
  })
})()
