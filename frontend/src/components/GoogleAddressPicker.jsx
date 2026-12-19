import { useEffect, useRef, useState } from 'react'

let mapsApiPromise

function loadGoogleMaps(apiKey) {
  if (window.google?.maps?.Geocoder) return Promise.resolve(window.google.maps)
  if (!apiKey) return Promise.reject(new Error('Add VITE_GOOGLE_MAPS_API_KEY to frontend/.env to enable the map picker.'))
  if (mapsApiPromise) return mapsApiPromise

  mapsApiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly`
    script.async = true
    script.defer = true
    script.onload = () => {
      if (window.google?.maps?.Geocoder) resolve(window.google.maps)
      else reject(new Error('Google Maps could not be initialized. Check the API key and enabled APIs.'))
    }
    script.onerror = () => reject(new Error('Google Maps could not be loaded. Check the API key and network connection.'))
    document.head.appendChild(script)
  }).catch((error) => {
    mapsApiPromise = null
    throw error
  })

  return mapsApiPromise
}

function addressFromComponents(components, formattedAddress, location) {
  const component = (...types) => {
    const match = components.find((entry) => types.some((type) => entry.types.includes(type)))
    return match?.long_name || ''
  }
  const address = [
    component('subpremise'),
    component('premise'),
    component('street_number'),
    component('route'),
  ].filter(Boolean).join(', ')
  return {
    address: address || String(formattedAddress || '').split(',').slice(0, 2).join(', ').trim(),
    locality: component('sublocality_level_1', 'sublocality', 'neighborhood'),
    city: component('locality', 'postal_town', 'administrative_area_level_2', 'administrative_area_level_3'),
    state: component('administrative_area_level_1'),
    pinCode: component('postal_code'),
    location,
  }
}

export default function GoogleAddressPicker({ initialLocation, onAddressSelected }) {
  const mapElement = useRef(null)
  const mapApi = useRef(null)
  const marker = useRef(null)
  const geocoder = useRef(null)
  const mapListeners = useRef([])
  const initialLocationRef = useRef(initialLocation)
  const onAddressSelectedRef = useRef(onAddressSelected)
  const [mapError, setMapError] = useState('')
  const [mapReady, setMapReady] = useState(false)
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

  useEffect(() => { onAddressSelectedRef.current = onAddressSelected }, [onAddressSelected])

  useEffect(() => {
    let active = true
    loadGoogleMaps(apiKey).then((maps) => {
      if (!active || !mapElement.current) return
      const initial = initialLocationRef.current
      const position = initial?.lat && initial?.lng
        ? { lat: Number(initial.lat), lng: Number(initial.lng) }
        : null
      const map = new maps.Map(mapElement.current, {
        center: position || { lat: 22.9734, lng: 78.6569 },
        zoom: position ? 16 : 5,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      })
      const addressMarker = new maps.Marker({
        map,
        position,
        draggable: true,
        title: 'Delivery location',
      })
      mapApi.current = map
      marker.current = addressMarker
      geocoder.current = new maps.Geocoder()
      setMapReady(true)
      setMapError('')

      const selectCoordinates = (coordinates) => {
        const selectedLocation = { lat: coordinates.lat(), lng: coordinates.lng() }
        addressMarker.setPosition(selectedLocation)
        map.panTo(selectedLocation)
        geocoder.current.geocode({ location: selectedLocation }, (results, status) => {
          if (status !== 'OK' || !results?.[0]) {
            setMapError('This location could not be converted to an address. Please enter the address manually.')
            return
          }
          setMapError('')
          onAddressSelectedRef.current(addressFromComponents(
            results[0].address_components,
            results[0].formatted_address,
            selectedLocation,
          ))
        })
      }

      mapListeners.current.push(map.addListener('click', (event) => {
        if (event.latLng) selectCoordinates(event.latLng)
      }))
      mapListeners.current.push(addressMarker.addListener('dragend', (event) => {
        if (event.latLng) selectCoordinates(event.latLng)
      }))
    }).catch((error) => {
      if (active) {
        setMapReady(false)
        setMapError(error.message)
      }
    })
    return () => {
      active = false
      mapListeners.current.forEach((listener) => listener.remove())
      mapListeners.current = []
      marker.current?.setMap(null)
      marker.current = null
      mapApi.current = null
      geocoder.current = null
    }
  }, [apiKey])

  const searchAddress = (event) => {
    event.preventDefault()
    if (!search.trim() || !geocoder.current) return
    setSearching(true)
    geocoder.current.geocode({ address: search.trim(), componentRestrictions: { country: 'IN' } }, (results, status) => {
      setSearching(false)
      if (status !== 'OK' || !results?.[0]?.geometry?.location) {
        setMapError('That address could not be found in Google Maps.')
        return
      }
      const result = results[0]
      const position = result.geometry.location
      mapApi.current?.setZoom(16)
      marker.current?.setPosition(position)
      mapApi.current?.panTo(position)
      setMapError('')
      onAddressSelectedRef.current(addressFromComponents(
        result.address_components || [],
        result.formatted_address,
        { lat: position.lat(), lng: position.lng() },
      ))
    })
  }

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapError('Location is not supported by this browser. You can still search or enter the address manually.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        const maps = window.google?.maps
        if (!maps || !geocoder.current) {
          setMapError('Google Maps is not ready yet.')
          return
        }
        const position = new maps.LatLng(coords.latitude, coords.longitude)
        marker.current?.setPosition(position)
        mapApi.current?.setZoom(16)
        mapApi.current?.panTo(position)
        geocoder.current.geocode({ location: position }, (results, status) => {
          if (status !== 'OK' || !results?.[0]) {
            setMapError('Your location was found, but Google Maps could not find its address.')
            return
          }
          setMapError('')
          onAddressSelectedRef.current(addressFromComponents(
            results[0].address_components,
            results[0].formatted_address,
            { lat: coords.latitude, lng: coords.longitude },
          ))
        })
      },
      (error) => {
        setLocating(false)
        setMapError(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Search the map or enter the address manually.'
          : 'Your current location could not be retrieved. Search the map or enter the address manually.')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  return (
    <section className="google-address-picker" aria-label="Choose address on Google Maps">
      <div className="google-address-picker-actions">
        <button type="button" className="button primary" onClick={useCurrentLocation} disabled={locating || !mapReady}>
          {locating ? 'Finding your location…' : 'Use my current location'}
        </button>
        <form onSubmit={searchAddress}>
          <label className="visually-hidden" htmlFor="address-map-search">Search for a place or address</label>
          <input id="address-map-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search a place or address" />
          <button type="submit" className="admin-secondary-button" disabled={searching || !mapReady}>{searching ? 'Searching…' : 'Search map'}</button>
        </form>
      </div>
      {mapError && <p className="form-error" role="status">{mapError}</p>}
      <p className="address-map-hint">Search, click the map, or drag the pin to fill the address fields. You can edit them before saving.</p>
      <div ref={mapElement} className="google-address-map" aria-label="Google map. Select a delivery location." />
    </section>
  )
}
