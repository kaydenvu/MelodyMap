<script>
    import Navbar from '$lib/components/Navbar.svelte';
    import Greetings from '$lib/components/Greetings.svelte';
    export let title = 'Melody Map';

    import { browser } from '$app/environment';
    import pkg from 'ngeohash';
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation'; 
    import { writable, get } from 'svelte/store';
    import { db, auth } from '$lib/firebase.client.js';
    import { onAuthStateChanged } from "firebase/auth";
    import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
    import { query, where, getDocs } from 'firebase/firestore';
    
	const { encode } = pkg;

    const PUBLIC_GOOGLE_MAPS_API_KEY = import.meta.env.VITE_PUBLIC_GOOGLE_MAPS_API_KEY;
    const EVENTS_PAGE_SIZE = 50;

    let Map, Marker, InfoWindow;
    let map_object; // the Google Maps object
    let map_element; // the DOM element
    let address = ""; // User's input for the address
    let coordinates = null; // Store the geocoded coordinates
    let errorMessage = ""; // Error message if geocoding fails
    let autocomplete;
    
    let directionsService;
    let directionsRenderer;

    let showLoadMoreButton = false; // Track when to show the button
    let isLoading = false; // Track when data is being fetched
    let eventsErrorMessage = '';
    let currentEventPage = 0;
    let currentPageUrl = writable(null); // Track the current page URL
    let concerts = writable([]); // Holds the list of concerts
    let filteredConcerts = writable([]); // Holds the filtered concerts

    // Define the search input and search type
    let searchType = "artist"; // Default search type (artist or venue)
    let searchInput = ""; // This is the text input for search
    let saveMessage = "";
    let savedEventIds = new Set();
    let savedEventsLoaded = false;

    let user = writable(null);  // To store user information
    let loading = writable(true); // To handle loading state

    onMount(() => onAuthStateChanged(auth, (currentUser) => {
            user.set(currentUser); // Set the user variable based on authentication state
            loading.set(false); // Set loading to false after checking auth state
            savedEventIds = new Set();
            savedEventsLoaded = !currentUser;
            if (currentUser) {
                loadSavedEventIds(currentUser.uid);
            } else {
                updateConcertList(get(filteredConcerts));
            }
    }));

    async function loadSavedEventIds(userId) {
        try {
            const savedEventsQuery = query(
                collection(db, 'saved_events'),
                where('userId', '==', userId)
            );
            const snapshot = await getDocs(savedEventsQuery);
            if (auth.currentUser?.uid !== userId) return;

            savedEventIds = new Set(
                snapshot.docs
                    .map((savedEvent) => savedEvent.data().eventId)
                    .filter(Boolean)
            );
        } catch (error) {
            console.error('Error loading saved events:', error);
            saveMessage = 'Could not check your saved events. Please try again.';
        } finally {
            if (auth.currentUser?.uid === userId) {
                savedEventsLoaded = true;
                updateConcertList(get(filteredConcerts));
            }
        }
    }

    function setSaveButtonState(button, event) {
        const alreadySaved = !!event.id && savedEventIds.has(event.id);
        button.textContent = alreadySaved
            ? 'Saved to Account Already'
            : savedEventsLoaded
                ? 'Save to My Account'
                : 'Checking Saved Status...';
        button.disabled = alreadySaved || !savedEventsLoaded;
        button.style.backgroundColor = alreadySaved ? '#888' : '#61b0ff';
        button.style.color = 'white';
        button.style.cursor = alreadySaved ? 'not-allowed' : 'pointer';
    }

    export function loadMoreEvents() {
        if (isLoading || !showLoadMoreButton || !Number.isFinite(lat) || !Number.isFinite(lng)) {
            return;
        }

        fetchMusicEvents(lat, lng, true).catch((error) => {
            console.error('Error loading more music events:', error);
        });
    }
    
    const initialMapDisplayOptions = {
        zoom: 8,
        center: { lat: 35, lng: -110 },
        mapId: 'SAMPLE_MAP_ID'
    };

    if (browser) {
        // Ensure the Google Maps script is loaded before using any maps functionality
        loadGoogleMapsAPI().then(() => {
            map_element = document.getElementById('map');
            initializeMap();
            initializeAutocomplete();
        });
    }

    async function loadGoogleMapsAPI() {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = `https://maps.googleapis.com/maps/api/js?key=${PUBLIC_GOOGLE_MAPS_API_KEY}&libraries=places&callback=initMap`;
            script.async = true;
            window.initMap = () => resolve();
            script.onerror = () => reject(new Error('Google Maps API failed to load'));
            document.head.appendChild(script);
        });
    }

    // Function to initialize the Google Maps Autocomplete API
    function initializeAutocomplete() {
        const input = document.getElementById('address');
        autocomplete = new google.maps.places.Autocomplete(input);
        autocomplete.setFields(['address_component', 'geometry']);

        // Add listener to handle the selected address
        autocomplete.addListener('place_changed', onPlaceChanged);
    }

    function onPlaceChanged() {
        const place = autocomplete.getPlace();
        if (!place.geometry) {
            errorMessage = "No details available for the selected address.";
            coordinates = null;
            return;
        }

        const location = place.geometry.location;
        // Update the address with the selected place's formatted address
        if (place.address_components) {
            address = place.address_components
                .map(component => component.long_name) // Extract long_name from each component
                .join(', '); // Combine the components with a comma and space
        } else {
            address = "Address details not available";
        }

        coordinates = {
            lat: location.lat(),
            lng: location.lng(),
        };    
        errorMessage = "";
    }
    // Function to geocode address using Google Maps Geocoding API
    async function geocodeAddress() {
        if (!address) {
            errorMessage = "Please enter an address.";
            return;
        }

        try {
            const response = await fetch(
                `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
                    address
                )}&key=${PUBLIC_GOOGLE_MAPS_API_KEY}`
            );

            const data = await response.json();

            console.log(address);
            console.log(data);

            if (data.status === "OK" && data.results.length > 0) {
                const location = data.results[0].geometry.location;
                coordinates = {
                    lat: location.lat,
                    lng: location.lng,
                };
                errorMessage = "";
            } else {
                errorMessage = "Could not find coordinates for the provided address.";
                coordinates = null;
            }
        } catch (error) {
            errorMessage = "An error occurred while fetching the coordinates.";
            coordinates = null;
        }
    }

    function useCoordinates() {
        if (coordinates && coordinates.lat && coordinates.lng) {
            const lat = coordinates.lat;
            const lng = coordinates.lng;

            // Center the map using the coordinates
            map_object.setCenter({ lat, lng });
            map_object.setZoom(10);
            clearMarkers();
            // Fetch music events based on the coordinates
            fetchMusicEvents(lat, lng)
                .then((data) => {
                    console.log("Fetched music events:", data);
                })
                .catch((error) => {
                    console.error("Error fetching music events:", error);
                    errorMessage = "There was an error fetching music events.";
                });
        } else {
            console.log("Coordinates are not valid:", coordinates);
            errorMessage = "Please provide a valid address first.";
        }
    }

    async function initializeMap() {
        await window.initMap;
        Map = google.maps.Map;
        Marker = google.maps.Marker;
        InfoWindow = google.maps.InfoWindow;

        directionsService = new google.maps.DirectionsService();
        directionsRenderer = new google.maps.DirectionsRenderer();

        map_object = new Map(map_element, initialMapDisplayOptions);
        directionsRenderer.setMap(map_object);
    }

    function onMapViewportChanged() {
        const center = map_object.getCenter();
        lat = center.lat();
        lng = center.lng();

        // Clear existing markers if necessary
        clearMarkers();

        // Fetch new events and update the list
        fetchMusicEvents(lat, lng).catch((error) => {
            console.error('Error searching this map area:', error);
        });
    }

    function clearMarkers() {
    for (let marker of concertMarkers) {
        marker.setMap(null);
    }
    concertMarkers = []; // Reset the markers array
}

    let lat, lng;

    
    function clearCoordinates() {
        lat = null;
        lng = null;
    }

	function get_current_position() {
        navigator.geolocation.getCurrentPosition((position) => {
            lat = position.coords.latitude;
            lng = position.coords.longitude;

            map_object.setCenter({ lat, lng });
            fetchMusicEvents(lat, lng).catch((error) => {
                console.error('Error searching near current position:', error);
            });
        }, (error) => {
            console.error('Error getting current position:', error);
        });
    }
    async function fetchMusicEvents(latitude, longitude, append = false) {
        if (isLoading) return;

        const page = append ? currentEventPage + 1 : 0;
        isLoading = true;
        eventsErrorMessage = '';
        if (!append) {
            currentEventPage = 0;
            showLoadMoreButton = false;
        }

        try {
            const params = new URLSearchParams({
                latitude: String(latitude),
                longitude: String(longitude),
                page: String(page)
            });
            const response = await fetch(`/api/events?${params}`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || `Event search failed (${response.status}).`);
            }

            const newEvents = data._embedded?.events || [];
            const existingEvents = append ? get(concerts) : [];
            const existingIds = new Set(existingEvents.map((event) => event.id));
            const events = append
                ? [...existingEvents, ...newEvents.filter((event) => !existingIds.has(event.id))]
                : newEvents;

            currentEventPage = page;
            const pageInfo = data.page;
            showLoadMoreButton = pageInfo
                ? pageInfo.number + 1 < pageInfo.totalPages
                : newEvents.length === EVENTS_PAGE_SIZE;
            concerts.set(events);
            filterSearch();
            return data;
        } catch (error) {
            console.error('Error fetching music events:', error);
            eventsErrorMessage = error instanceof Error
                ? `Could not load concerts: ${error.message}`
                : 'Could not load concerts. Please try again.';
            throw error;
        } finally {
            isLoading = false;
        }
    }
    function calculateGeoHash(latitude, longitude) {
        return encode(latitude, longitude, 5); // GeoHash precision
    }

	let selectedEventDetails = null;

	// Define an array to store concert markers
	let concertMarkers = [];
    let openInfoWindow = null;

    function showConcertList() {
    const sidebarContainer = document.getElementById('sidebar-container');
    sidebarContainer.style.display = 'block'; // Show the concert list container
    console.log('Concert list shown'); // Debugging: Check if concert list is shown
}

	function create_marker(lat, lng, event) {
        const marker = new Marker({
            map: map_object,
            position: { lat, lng },
            title: event.name
        });
        concertMarkers.push(marker);

        marker.addListener('click', () => {
        showConcertList(); // Show the concert list when a marker is clicked
        const infoWindowContent = document.createElement('div');
		infoWindowContent.className = 'event-details'; // Apply the event-details class

        const title = document.createElement('h3');
        title.textContent = event.name;

        const startDate = document.createElement('p');
        startDate.textContent = event.dates.start.localDate;

        const venueName = document.createElement('p');
        venueName.textContent = event._embedded.venues[0].name;

		const address = document.createElement('p');
		address.textContent = event._embedded.venues[0].address.line1;

		const info = document.createElement('p');
        info.textContent = event.info;

        infoWindowContent.appendChild(title);
        infoWindowContent.appendChild(startDate);
        infoWindowContent.appendChild(venueName);
		infoWindowContent.appendChild(address);
		infoWindowContent.appendChild(info);

        // Add a button or link in your infoWindowContent that calls getDirections when clicked
        const directionsButton = document.createElement('button');
        directionsButton.textContent = 'Get Directions';
        directionsButton.onclick = () => {
            if (openInfoWindow) { 
                openInfoWindow.close(); // Close the currently open info window
            }
            getDirections({ lat, lng });
            // Toggle the visibility of the directions container
            const directionsContainer = document.getElementById('directions-container');
            if (directionsContainer.style.display === 'none') {
                directionsContainer.style.display = 'block';
            } else {
                directionsContainer.style.display = 'none';
            }
        };

        directionsButton.addEventListener('click', () => {
                    // Toggle the visibility of the directions container
            if (directionsContainer.style.display === 'none') {
                directionsContainer.style.display = 'block';
            } else {
                directionsContainer.style.display = 'none';
            }
        });

        
        infoWindowContent.appendChild(directionsButton);

        const markerInfoWindow = new InfoWindow({
        content: infoWindowContent
    });

        marker.addListener('click', () => {
        if (openInfoWindow) {
            openInfoWindow.close(); // Close the currently open info window
        }
        markerInfoWindow.open(map_object, marker);
        openInfoWindow = markerInfoWindow; // Update openInfoWindow to this infoWindow
    });

            selectedEventDetails = event; // For use in a detailed view if needed
        });
    }


    function processConcertData(data) {
        if (!data || !data._embedded || !data._embedded.events) {
            return;
        }

        data._embedded.events.forEach(event => {
            const venues = event._embedded?.venues;
            if (venues && venues.length > 0) {
                const venue = venues[0];
                const latitude = parseFloat(venue.location?.latitude);
                const longitude = parseFloat(venue.location?.longitude);
                if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
                    create_marker(latitude, longitude, event);
                }
            }
        });
    }

	function updateConcertList(events = []) {
        const concertListElement = document.getElementById('concert-list-items');
        if (!concertListElement) return;

        concertListElement.innerHTML = '';

        if (!events.length) {
            const emptyItem = document.createElement('li');
            emptyItem.className = 'concert-item';
            emptyItem.textContent = 'No concerts match your search.';
            concertListElement.appendChild(emptyItem);
            return;
        }

        const uniqueEventNames = new Set();
        events.sort((a, b) => {
            const dateA = new Date(a.dates?.start?.localDate || 0);
            const dateB = new Date(b.dates?.start?.localDate || 0);
            return dateA - dateB;
        });

        events.forEach((event) => {
            if (!uniqueEventNames.has(event.name)) {
            const concertItem = document.createElement('li');
            concertItem.className = 'concert-item';
                
            const eventName = document.createElement('h2');
            eventName.className = 'event-name';
            eventName.textContent = event.name; // Set event name as text content
            concertItem.appendChild(eventName); // Add bold event name to li element

            const eventDetailDiv = document.createElement('div');
            eventDetailDiv.className = 'event-details';

            const startDate = document.createElement('p');
            startDate.textContent = `Date: ${event.dates.start.localDate}`;
            eventDetailDiv.appendChild(startDate);

            const venueName = document.createElement('p');
            venueName.textContent = `Venue: ${event._embedded?.venues?.[0]?.name || 'Unavailable'}`;
            eventDetailDiv.appendChild(venueName);

            const startDateTime = document.createElement('p');
            startDateTime.textContent = event.dates.start.localTime
                ? `Time: ${event.dates.start.localTime}`
                : 'Time: Unavailable';
            eventDetailDiv.appendChild(startDateTime);

            const address = document.createElement('p');
            address.textContent = `Address: ${event._embedded?.venues?.[0]?.address?.line1 || 'Unavailable'}`;
            eventDetailDiv.appendChild(address);

            if (event.url) { // Check if the event.url property exists
                const ticketLink = document.createElement('a');
                ticketLink.href = event.url; // Set the URL for the ticket link
                ticketLink.textContent = 'Tickets'; // Text displayed for the link
                ticketLink.target = '_blank'; // Open link in a new tab
                ticketLink.style.background = '#61b0ff';
                ticketLink.style.color = 'white';
                ticketLink.style.border = 'none';
                ticketLink.style.padding = '10px 20px';
                ticketLink.style.borderRadius = '5px';
                ticketLink.style.cursor = 'pointer';
                eventDetailDiv.appendChild(ticketLink);
            }

            const saveButton = document.createElement('button');
            saveButton.type = 'button';
            setSaveButtonState(saveButton, event);
            saveButton.addEventListener('click', () => saveEventDetails(event, saveButton));
            eventDetailDiv.appendChild(saveButton);

            concertItem.appendChild(eventDetailDiv);
            concertListElement.appendChild(concertItem);
            uniqueEventNames.add(event.name);
            }
        });
    }

 // Function to filter concerts based on search input
    function filterSearch() {
        const query = searchInput.toLowerCase().trim();
        const concertList = get(concerts);
        const result = concertList.filter((concert) => {
            if (!query) return true;

            const eventName = concert.name?.toLowerCase() || '';
            const venueName = concert._embedded?.venues?.[0]?.name?.toLowerCase() || '';
            const attractions = (concert._embedded?.attractions || [])
                .map((attraction) => attraction.name?.toLowerCase() || '')
                .join(' ');

            if (searchType === 'venue') {
                return venueName.includes(query);
            }
            return eventName.includes(query) || attractions.includes(query);
        });

        result.sort((a, b) => {
            const dateA = new Date(a.dates?.start?.localDate || 0);
            const dateB = new Date(b.dates?.start?.localDate || 0);
            return dateA - dateB;
        });

        filteredConcerts.set(result);
        updateConcertList(result);
        clearMarkers();
        processConcertData({ _embedded: { events: result } });
    }



function getDirections(destination) {
    if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const origin = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                calculateAndDisplayRoute(origin, destination);
            },
            (error) => {
                console.error('Error getting current position for directions:', error);
            }
        );
    } else {
        // Handle the case where the browser doesn't support geolocation
        console.error('Geolocation is not supported by this browser.');
    }
}

function displayTravelDuration(directionsResult) {
    const route = directionsResult.routes[0];
    const duration = route.legs[0].duration.text;

    const durationElement = document.getElementById('travel-duration');
    durationElement.textContent = `Estimated Travel Time: ${duration}`;
}


function displayTravelDistance(directionsResult) {
    const route = directionsResult.routes[0];
    const distance = route.legs[0].distance.text;

    const distanceElement = document.getElementById('travel-distance');
    distanceElement.textContent = `Travel Distance: ${distance}`;
}

function calculateAndDisplayRoute(origin, destination) {
    const request = {
        origin: origin,
        destination: destination,
        travelMode: google.maps.TravelMode.DRIVING // You can change the travel mode
    };

    directionsService.route(request, function(response, status) {
        if (status === 'OK') {
            // Display the route on the map
            directionsRenderer.setDirections(response);
            // Extract and display the travel distance
            displayTravelDistance(response);
            displayTravelDuration(response);

            // Clear previous directions content
            const directionsContent = document.getElementById('directions-instructions');
            directionsContent.innerHTML = '';

            // Get the directions steps as an array
            const steps = response.routes[0].legs[0].steps;

            // Create the content for the directions pop-up
            let directionsList = '<h3>Directions</h3><ol>';
            for (let i = 0; i < steps.length; i++) {
                directionsList += `<li>${steps[i].instructions}</li>`;
            }
            directionsList += '</ol>';

            // Set the directions content in the designated element
            directionsContent.innerHTML = directionsList;
        } else {
            window.alert('Directions request failed due to ' + status);
        }
    });

    document.addEventListener('DOMContentLoaded', function() {
    const directionsContainer = document.getElementById('directions-container');
    const getDirectionsBtn = document.getElementById('getDirectionsBtn');

    // Hide the directions container by default
    directionsContainer.style.display = 'none';

    getDirectionsBtn.addEventListener('click', function() {
        // Toggle the visibility of the directions container
        if (directionsContainer.style.display === 'none') {
            directionsContainer.style.display = 'block';
        } else {
            directionsContainer.style.display = 'none';
        }
    });
});

}


    // Function to save event details to Firestore
    async function saveEventDetails(eventToSave = selectedEventDetails, button = null) {
        const currentUser = auth.currentUser;
        if (!currentUser) {
            saveMessage = "Please log in to save this concert.";
            goto('/Login');
            return;
        }

        if (!eventToSave) {
            saveMessage = "Select a concert before saving it.";
            return;
        }
        if (!eventToSave.id) {
            saveMessage = "This concert does not have an event ID and cannot be saved.";
            return;
        }

        const originalButtonText = button?.textContent;
        if (button) {
            button.disabled = true;
            button.textContent = 'Saving...';
        }
        saveMessage = "";

        try {
            const venue = eventToSave._embedded?.venues?.[0];
            const eventDate = eventToSave.dates?.start?.localDate;
            if (!eventDate) {
                throw new Error('The concert is missing its date.');
            }

            const eventData = {
                userId: currentUser.uid,
                eventId: eventToSave.id,
                name: eventToSave.name || 'Concert',
                date: eventDate,
                time: eventToSave.dates.start.localTime || 'Unavailable',
                venue: venue?.name || 'Unavailable',
                address: venue?.address?.line1 || 'Unavailable',
                url: eventToSave.url || null,
                savedAt: serverTimestamp()
            };

            const q = query(
                collection(db, 'saved_events'),
                where('userId', '==', currentUser.uid)
            );

            const querySnapshot = await getDocs(q);
            const alreadySaved = querySnapshot.docs.some((savedEvent) => {
                return savedEvent.data().eventId === eventData.eventId;
            });
            if (alreadySaved) {
                savedEventIds = new Set([...savedEventIds, eventData.eventId]);
                saveMessage = "This concert is already saved to your account.";
                updateConcertList(get(filteredConcerts));
                if (button) setSaveButtonState(button, eventToSave);
                return;
            }

            await addDoc(collection(db, 'saved_events'), eventData);
            savedEventIds = new Set([...savedEventIds, eventData.eventId]);
            saveMessage = "Concert saved to your account.";
            updateConcertList(get(filteredConcerts));
            if (button) setSaveButtonState(button, eventToSave);
        } catch (error) {
            console.error("Error saving event:", error);
            saveMessage = "Could not save this concert. Please try again.";
            if (button) {
                button.disabled = false;
                button.textContent = originalButtonText;
            }
        }
    }

</script>

<Greetings/>
<Navbar />

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poetsen+One&display=swap" rel="stylesheet">

<svelte:head>
    <title>{title}</title>
</svelte:head>

<div id="app-container">
    <div id="map-container">
        <div id="map"></div>
    </div>

    <div id="sidebar-container">
        <h2>Concerts</h2>
        <div class="search-container" style="margin-bottom: 20px;">
            <select id="search-type" bind:value={searchType} on:change={filterSearch} style="width: 100%; padding: 8px; margin-bottom: 10px;">
                <option value="artist">Artist</option>
                <option value="venue">Venue</option>
            </select>
            <input 
                type="text" 
                id="search-input" 
                bind:value={searchInput} 
                on:input={filterSearch}
                on:keydown={(event) => event.key === 'Enter' && filterSearch()}
                placeholder="Search by concert or artist" 
                style="width: 100%; padding: 8px; margin-bottom: 10px;" 
            />
            <button 
                id="search-button" 
                on:click={filterSearch} 
                style="width: 100%; padding: 10px; background-color: #61b0ff; color: white; border: none; cursor: pointer;">
                Search
            </button>
        </div>

        <!-- Concert List -->
        <ul id="concert-list-items" style="list-style: none; padding: 0; margin: 0;">
        </ul>
        {#if eventsErrorMessage}
            <p role="alert">{eventsErrorMessage}</p>
        {/if}
        {#if saveMessage}
            <p role="status">{saveMessage}</p>
        {/if}
        <button id="load-more-button" on:click={loadMoreEvents} disabled={isLoading || !showLoadMoreButton}>
            {isLoading ? 'Loading...' : 'Load More'}
        </button>
    </div>
</div>
<!-- 
	<div class="input-container">
		<label for="lat">Latitude:</label>
		<input name="lat" type="text" bind:value={lat} />
		<label for="lng">Longitude:</label>
		<input name="lng" type="text" bind:value={lng} />
	</div>
-->
<div class="button-container">
    <button id="currentPositionBtn" on:click={get_current_position}>Search by Current Position</button>
    <button id="searchAreaBtn" on:click={onMapViewportChanged}>Search in this area</button>
    <!-- <button id="clearCoordinatesBtn" on:click={clearCoordinates}>Clear Coordinates</button>
    -->
    <div class="address-search-container">
        <h1>Search by Address</h1>

        <label for="address">Enter Address:</label>
        <input 
            type="text" 
            id="address" 
            bind:value={address} 
            placeholder="Type address" 
        />

        <button on:click={geocodeAddress}>Search</button>

        {#if errorMessage}
            <p class="error">{errorMessage}</p>
        {/if}

        {#if coordinates}
            <p>Address: {address}</p>
            <button on:click={useCoordinates}>Search Here</button>
        {/if}
    </div>
</div>

<div id="directions-container" style="display: none;">
    <div id="travel-distance"></div>
    <div id="travel-duration"></div>
    <div id="directions-instructions"></div>
</div>


{#if selectedEventDetails}
    <div class="event-details">
        <h2>{selectedEventDetails.name}</h2>
        <p>Date: {selectedEventDetails.dates.start.localDate}</p>
        <p>Venue: {selectedEventDetails._embedded.venues[0].name}</p>
        <p>Address: {selectedEventDetails._embedded.venues[0].address.line1}</p>
        {#if selectedEventDetails.info}
            <p>Info: {selectedEventDetails.info}</p>
        {:else}
            <p>Info: Unavailable</p>
        {/if}
        <img src={selectedEventDetails.images[0].url} alt={selectedEventDetails.name} style="width: 100%; max-width: 300px;">
        <p><a href={selectedEventDetails.url} target="_blank">Tickets</a></p>
        {#if $user}
            <p>
                <button
                    on:click={(event) => saveEventDetails(selectedEventDetails, event.currentTarget)}
                    disabled={!savedEventsLoaded || savedEventIds.has(selectedEventDetails.id)}
                    style="background-color: {savedEventIds.has(selectedEventDetails.id) ? '#888' : '#61b0ff'}; cursor: {savedEventIds.has(selectedEventDetails.id) ? 'not-allowed' : 'pointer'};"
                    class="login-btn"
                >
                    {savedEventIds.has(selectedEventDetails.id)
                        ? 'Saved to Account Already'
                        : savedEventsLoaded
                            ? 'Save to My Account'
                            : 'Checking Saved Status...'}
                </button>
            </p>
        {:else}
            <!-- Button to prompt user to log in -->
            <p>Please <button on:click={() => goto('/Login')} class="login-btn">Log in</button> to save this event.</p>
        {/if}
    </div>
{/if}



<style>
	@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@200;300;400;500;600;700&display=swap');

	:global {
        body {
            background-color: #f0f0f0; 
        }
    }
	.input-container {
        margin-bottom: 10px;
    }

    .input-container label {
        width: 60px;
        text-align: right;
        margin-bottom: 30px;
    }

    .input-container input {
        flex: 1;
        padding: 8px;
        border: 1px solid #ccc;
        border-radius: 4px;
        font-size: 16px;
		margin-right: 36px;
        transform: translate(0%, 10%);
    }

    .input-container label {
        font-size: 16px;
        color: #333;
    }
	
    #map {
        height: 640px;
		margin-right: 20px;
		border-radius: 10px;
		margin-top: 10px;
    }

	/* Style the buttons */
	#currentPositionBtn,
	#searchAreaBtn,
    #clearCoordinatesBtn{
		text-align: center;
		margin-top: 0px;
		padding: 10px 20px;
		background-color: #61b0ff; /* Blue background */
		color: white;
		border: none;
		cursor: pointer;
		border-radius: 5px;
		transition: background-color 0.3s ease;
	}

	/* Hover effect */
	#currentPositionBtn:hover,
	#searchAreaBtn:hover,
    #clearCoordinatesBtn:hover{
		background-color: #4aa0f7; /* Darker blue */
	}

    /* Container style */
    .event-details {
        /* border: 2px solid #BCD8C1; */
        border-radius: 5px;
        box-shadow: 0px 10px 12px rgba(0, 0, 0, 0.1);
        position: absolute;
        transform: translate(12%, 5%);
        width: 1000px;
        padding: 20px;
        background-color: #252826;
    }

    /* Center align all text content */
    .event-details * {
        text-align: center;
        color:#fff
    }

    /* Style the image */
    .event-details img {
        display: block;
        margin: 0 auto;
        max-width: 100%;
        border-radius: 5px;
        margin-bottom: 10px;
    }

    /* Style the title */
    .event-details h2 {
        font-family: "Poetsen One", sans-serif;
        color: #fff; 
        font-size: 24px;
        margin-bottom: 10px;
    }

    /* Style the description paragraphs */
    .event-details p {
        line-height: 1.6;
        margin-bottom: 10px;
        font-family: 'Poppins', sans-serif;
    }

    /* Style the anchor links */
    .event-details a {
        display: inline-block;
        margin-top: 15px;
        padding: 8px 20px;
        background-color: #007bff; /* Blue background color */
        color: #fff; /* White text color */
        text-decoration: none;
        border-radius: 5px;
        transition: background-color 0.3s ease;
    }

    /* Hover effect for anchor links */
    .event-details a:hover {
        background-color: #0056b3; /* Darker blue */
    }


    #app-container {
        display: flex;
        height: 100vh; /* Use the full height of the viewport */
        margin: 0;
        padding: 0;
    }

    #map-container {
        width: 80%;
		position: relative;
        flex-grow: 1; /* Allow the map to fill the remaining space */
        padding: 0;  /* Remove padding */
        justify-content: space-between;
        margin-bottom: 0px;
    }

    #sidebar-container {
        display: none;
        width: 300px; /* Set a fixed width for the sidebar */
        overflow-y: auto; /* Add scroll for overflowing content */
        background-color: white;
        box-shadow: -2px 0 5px rgba(0, 0, 0, 0.1);
        padding: 20px; 
    }

    #concert-list-items {
        list-style-type: none;
        padding: 0;
        margin: 0;
        color: #656565;
        margin-bottom: 10px; /* Adjust as needed */
    }

    #sidebar-container h2 {
        color: #333;                  /* Change the text color */
        font-size: 1.5em;             /* Set the font size */
        margin: 0 0 20px 0;           /* Add some margin */
        padding: 10px;                /* Add some padding */
        border-bottom: 2px solid #eaeaea; /* Add a bottom border */
        font-family: Roboto;
        text-align: center;           /* Center the text */
        /* Add additional styles as needed */
    }

    /* Style for the directions container */
    #directions-container {
        background-color: #f8f9fa; /* Light background color */
        border: 1px solid #ced4da; /* Gray border */
        border-radius: 8px; /* Rounded corners */
        padding: 20px; /* Increased padding */
        max-height: 400px; /* Increased maximum height */
        overflow-y: auto; /* Enable scrolling */
        transition: opacity 0.3s ease; /* Fade-in animation */
        opacity: 0; /* Initially hidden */
    }

    /* Style for the travel distance */
    #travel-distance {
        font-weight: bold;
        text-align: center;
        font-size: 1.2em;
    }

    /* Style for the travel duration */
    #travel-duration {
        font-weight: bold;
        text-align: center;
    }

    /* Hover effect for the directions container */
    #directions-container:hover {
        opacity: 1; /* Show container on hover */
    }

    /* Animation for expanding/collapsing directions container */
    @keyframes expandDown {
        from {
            max-height: 0;
            opacity: 0;
        }
        to {
            max-height: 400px;
            opacity: 1;
        }
    }

    /* Apply animation to directions container */
    #directions-container {
        animation: expandDown 0.5s ease forwards; /* Animation on opening */
    }

    /* Style for the load more button */
    #load-more-button {
        display: block;
        margin: 0 auto;
        padding: 10px 20px;
        background-color: #61b0ff; /* Blue background */
        color: white; /* White text color */
        border: none; /* Remove border */
        border-radius: 5px; /* Rounded corners */
        cursor: pointer; /* Change cursor to pointer */
        transition: background-color 0.3s ease; /* Smooth transition */
        margin-top: 30px; /* Add some top margin */
    }

    /* Hover effect for the load more button */
    #load-more-button:hover {
        background-color: #4aa0f7; /* Darker blue */
    }

    /* Style for the search input */
    #search-input {
        border: 1px solid #ccc; /* Add border */
        border-radius: 4px; /* Rounded corners */
        font-size: 9px; /* Set font size */
        width: 65%; /* Set width */
        margin-right: 10px; /* Add right margin */
        padding: 8px; /* Add padding */
    }

    /* Style for the search button */
    #search-button {
        padding: 6px 10px; /* Add padding */    
        background-color: #61b0ff; /* Blue background */
        color: white; /* White text color */
        border: none; /* Remove border */
        border-radius: 4px; /* Rounded corners */
        cursor: pointer; /* Change cursor to pointer */
        transition: background-color 0.3s ease; /* Smooth transition */
    }

    /* Hover effect for the search button */
    #search-button:hover {
        background-color: #4aa0f7; /* Darker blue */
    }

    /* Style for the search container */
    .search-container {
        display: flex; /* Use flexbox */
        align-items: center; /* Center vertically */
        margin-bottom: 20px; /* Add bottom margin */
        padding: 0;  /* Remove padding */
    }

    /* Style for the search type select */
    #search-type {
        border: 1px solid #ccc; /* Add border */
        border-radius: 4px; /* Rounded corners */
        font-size: 9px; /* Set font size */
        padding: 6px; /* Add padding */
        margin-right: 10px; /* Add right margin */
    }

    .button-container {
        display: flex;
        flex-direction: row;  /* Align items horizontally */
        gap: 20px;  /* Space between items */
        align-items: center;  /* Vertically align items */
        padding: 0;  /* Remove padding */
        margin-top: 0px; /* Space between map container and buttons */
    }

    .login-btn {
        background-color: #61b0ff; /* Blue background */
        color: white;  /* White text */
        border: none;  /* Remove border */
        padding: 10px 20px;  /* Add padding */
        border-radius: 5px;  /* Rounded corners */
        cursor: pointer;  /* Pointer cursor on hover */
        font-size: 16px;  /* Larger font size */
        transition: background-color 0.3s ease;  /* Smooth transition for background color */
    }

    .login-btn:hover {
        background-color: #5096d0; /* Darker blue on hover */
    }
</style>