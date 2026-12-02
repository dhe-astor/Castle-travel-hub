/**
 * Castle Travel Hub - Public Site Dynamic Sync
 * Synchronizes with the exact Supabase database structure.
 */

document.addEventListener("DOMContentLoaded", () => {
    // Mount Customer Feedback modal immediately (never wait on remote DB queries)
    initCustomerFeedbackModal();

    if (!window.CastleDB) return;

    // Run independent sync tasks concurrently so nothing blocks UI interaction
    syncSiteSettings();
    syncEnquiryForms();
    syncDestinations();

    const reviewsGrid = document.querySelector('.reviews-grid');
    if (reviewsGrid) {
        initDynamicReviews(reviewsGrid);
    }

    syncGallery();

    // ================= 1. DYNAMIC SITE SETTINGS =================
    async function syncSiteSettings() {
        try {
            const settings = await window.CastleDB.settings.getAll();
            if (settings) {
                // Update Phone Numbers
                if (settings.phone) {
                    document.querySelectorAll('[data-bind="phone"], a[href^="tel:"]').forEach(el => {
                        if (el.tagName === 'A') el.href = `tel:${settings.phone.replace(/\s+/g, '')}`;
                        el.textContent = el.textContent.includes('📞') ? `📞 ${settings.phone}` : settings.phone;
                    });
                }

                // Update WhatsApp Buttons
                if (settings.whatsapp) {
                    const cleanWhatsApp = settings.whatsapp.replace(/[^0-9]/g, '');
                    document.querySelectorAll('.whatsapp-btn, a[href*="wa.me"]').forEach(btn => {
                        btn.href = `https://wa.me/${cleanWhatsApp}`;
                    });
                }

                // Update Email
                if (settings.email) {
                    document.querySelectorAll('[data-bind="email"], a[href^="mailto:"]').forEach(el => {
                        if (el.tagName === 'A') el.href = `mailto:${settings.email}`;
                        el.textContent = el.textContent.includes('✉️') ? `✉️ ${settings.email}` : settings.email;
                    });
                }

                // Update Address
                if (settings.address) {
                    document.querySelectorAll('[data-bind="address"]').forEach(el => {
                        el.textContent = settings.address;
                    });
                }

                // Update Social Links if present
                if (settings.instagram) {
                    document.querySelectorAll('a[href*="instagram.com"]').forEach(a => a.href = settings.instagram);
                }
                if (settings.facebook) {
                    document.querySelectorAll('a[href*="facebook.com"]').forEach(a => a.href = settings.facebook);
                }
            }
        } catch (err) {
            console.warn('Settings sync notice:', err);
        }
    }

    // ================= 2. ENQUIRY FORM SYNC =================
    function syncEnquiryForms() {
        const enquiryForms = document.querySelectorAll('.enquiry-form');
        enquiryForms.forEach(form => {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();

                const submitBtn = form.querySelector('button[type="submit"]');
                const originalBtnText = submitBtn ? submitBtn.innerHTML : 'Submit';
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.innerHTML = '<span>⏳ Sending Enquiry...</span>';
                }

                const formData = new FormData(form);
                const enquiryPayload = {
                    name: formData.get('name') || '',
                    phone: formData.get('phone') || '',
                    email: formData.get('email') || '',
                    travel_date: formData.get('travel_date') || null,
                    people: parseInt(formData.get('travelers')) || parseInt(formData.get('people')) || 1,
                    destination: formData.get('destination') || '',
                    message: formData.get('message') || ''
                };

                try {
                    await window.CastleDB.enquiries.create(enquiryPayload);
                } catch (dbErr) {
                    console.warn('Database enquiry insert notice:', dbErr);
                }

                // Background Web3Forms Owner Email Notification
                try {
                    const web3Data = new FormData();
                    web3Data.append('access_key', window.CASTLE_CONFIG?.WEB3FORMS_ACCESS_KEY || 'b865e85a-6c77-40e9-a1ec-2bb36d47dce1');
                    web3Data.append('subject', `New Travel Enquiry from ${enquiryPayload.name} - Castle Travel Hub`);
                    web3Data.append('name', enquiryPayload.name);
                    web3Data.append('phone', enquiryPayload.phone);
                    web3Data.append('email', enquiryPayload.email);
                    web3Data.append('travel_date', enquiryPayload.travel_date || 'Not specified');
                    web3Data.append('travelers', enquiryPayload.people);
                    web3Data.append('destination', enquiryPayload.destination || 'Not specified');
                    web3Data.append('message', enquiryPayload.message || 'No message provided');

                    fetch('https://api.web3forms.com/submit', {
                        method: 'POST',
                        body: web3Data
                    }).catch(e => console.log('Web3forms background notify:', e));
                } catch (notifyErr) {}

                // Show Toast & Reset Form
                showEnquirySuccessModal(enquiryPayload.name);
                form.reset();

                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalBtnText;
                }
            });
        });
    }

    function showEnquirySuccessModal(name) {
        let modal = document.getElementById('castle-enquiry-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'castle-enquiry-modal';
            modal.innerHTML = `
                <div style="position: fixed; inset: 0; background: rgba(15,23,42,0.7); backdrop-filter: blur(4px); z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px; animation: fadeIn 0.3s ease;">
                    <div style="background: white; border-radius: 20px; max-width: 480px; width: 100%; padding: 35px 30px; text-align: center; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); border-top: 6px solid #047857;">
                        <div style="width: 70px; height: 70px; background: #ecfdf5; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 34px; margin: 0 auto 20px; color: #047857;">✓</div>
                        <h3 style="font-family: 'Outfit', sans-serif; font-size: 1.6rem; color: #0f172a; margin-bottom: 10px;">Enquiry Received!</h3>
                        <p style="color: #475569; font-size: 0.95rem; margin-bottom: 25px; line-height: 1.6;">Thank you, <strong id="modal-client-name">Traveler</strong>. Your trip requirements have been safely received. Our travel expert will contact you shortly.</p>
                        <button id="modal-close-btn" style="background: #047857; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: 600; cursor: pointer; font-size: 1rem;">Got It, Thanks!</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            modal.querySelector('#modal-close-btn').addEventListener('click', () => modal.remove());
            modal.addEventListener('click', (e) => {
                if (e.target === modal.firstElementChild) modal.remove();
            });
        }
        const nameSpan = modal.querySelector('#modal-client-name');
        if (nameSpan) nameSpan.textContent = name || 'Traveler';
    }

    // ================= 3. DYNAMIC POPULAR DESTINATIONS =================
    async function syncDestinations() {
        const destinationGrid = document.querySelector('.destination-grid');
        if (!destinationGrid) return;
        try {
            const destinations = await window.CastleDB.destinations.getAll(true);
            destinationGrid.innerHTML = '';

            if (!Array.isArray(destinations) || destinations.length === 0) {
                destinationGrid.innerHTML = `<p style="grid-column: 1 / -1; text-align: center; color: var(--gray-600); padding: 30px;">No destinations added yet. Please check back soon!</p>`;
                return;
            }

            destinations.forEach((dest, index) => {
                const card = document.createElement('div');
                card.className = 'destination-card';
                card.setAttribute('data-aos', 'fade-up');
                card.setAttribute('data-aos-delay', (index % 4) * 100);
                const imgHtml = dest.image_url
                    ? `<img src="${escapeHtml(dest.image_url)}" alt="${escapeHtml(dest.name)}" onerror="this.style.display='none'">`
                    : '';
                const durationHtml = dest.duration
                    ? `<span class="destination-badge">${escapeHtml(dest.duration)}</span>`
                    : '';
                const priceHtml = dest.price
                    ? `<div style="color: #047857; font-weight: 700; margin-top: 8px;">Starting ₹${Number(dest.price).toLocaleString('en-IN')}</div>`
                    : '';

                card.innerHTML = `
                    <div class="destination-image-wrapper">
                        ${imgHtml}
                        ${durationHtml}
                    </div>
                    <div class="destination-info">
                        <h3>${escapeHtml(dest.name)}</h3>
                        <p>${escapeHtml(dest.description)}</p>
                        ${priceHtml}
                    </div>
                `;
                destinationGrid.appendChild(card);
            });
        } catch (err) {
            console.warn('Destinations sync notice:', err);
            destinationGrid.innerHTML = `<p style="grid-column: 1 / -1; text-align: center; color: var(--gray-600); padding: 30px;">Unable to load destinations right now.</p>`;
        }
    }

    function escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ================= 4. DYNAMIC AUTO-ROTATING REVIEWS =================
    async function initDynamicReviews(gridEl) {
        const controlsEl = document.getElementById('reviews-controls');
        const dotsEl = document.getElementById('reviews-dots');
        const prevBtn = document.getElementById('reviews-prev-btn');
        const nextBtn = document.getElementById('reviews-next-btn');
        const wrapperEl = gridEl.closest('.reviews-carousel-wrapper') || gridEl;

        function formatReviewDate(dateValue) {
            if (!dateValue) return 'Recent';
            const parsed = new Date(dateValue);
            if (Number.isNaN(parsed.getTime())) return 'Recent';
            return parsed.toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            });
        }

        function getVisibleCount(total) {
            if (window.innerWidth >= 992) return Math.min(3, total);
            if (window.innerWidth >= 640) return Math.min(2, total);
            return 1;
        }

        try {
            const rawReviews = await window.CastleDB.reviews.getAll(true);
            if (!Array.isArray(rawReviews) || rawReviews.length === 0) return;

            // Always show newest reviews first
            const reviews = [...rawReviews].sort((a, b) => {
                const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
                const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
                return timeB - timeA;
            });

            let currentIndex = 0;
            let autoRotateTimer = null;
            let lastVisibleCount = getVisibleCount(reviews.length);

            function getPaginationItems(currentPage, totalPages) {
                if (totalPages <= 4) {
                    return Array.from({ length: totalPages }, (_, i) => i + 1);
                }

                if (currentPage <= 2) {
                    return [1, 2, 3, '...', totalPages];
                }
                if (currentPage === 3) {
                    if (totalPages === 5) return [1, 2, 3, 4, 5];
                    return [1, 2, 3, 4, '...', totalPages];
                }
                if (currentPage >= totalPages - 1) {
                    return [1, '...', totalPages - 2, totalPages - 1, totalPages];
                }
                if (currentPage === totalPages - 2) {
                    return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
                }
                return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
            }

            function renderPagination() {
                if (!dotsEl) return;
                dotsEl.innerHTML = '';
                const totalPages = reviews.length;
                const currentPage = currentIndex + 1;
                const items = getPaginationItems(currentPage, totalPages);

                items.forEach(item => {
                    if (item === '...') {
                        const dots = document.createElement('span');
                        dots.className = 'reviews-ellipsis';
                        dots.textContent = '...';
                        dots.setAttribute('aria-hidden', 'true');
                        dotsEl.appendChild(dots);
                        return;
                    }

                    const pageBtn = document.createElement('button');
                    pageBtn.type = 'button';
                    pageBtn.className = `reviews-page-btn ${item === currentPage ? 'active' : ''}`;
                    pageBtn.textContent = String(item);
                    pageBtn.setAttribute('aria-label', `Go to review ${item} of ${totalPages}`);
                    if (item === currentPage) {
                        pageBtn.setAttribute('aria-current', 'page');
                    }
                    pageBtn.addEventListener('click', () => {
                        const targetIndex = item - 1;
                        if (targetIndex === currentIndex) return;
                        const dir = targetIndex < currentIndex ? 'prev' : 'next';
                        currentIndex = targetIndex;
                        renderReviewsWindow(dir);
                        restartAutoRotate();
                    });
                    dotsEl.appendChild(pageBtn);
                });
            }

            function renderReviewsWindow(animateDirection = '') {
                const visibleCount = getVisibleCount(reviews.length);
                lastVisibleCount = visibleCount;
                gridEl.innerHTML = '';

                const animClass = animateDirection === 'prev'
                    ? 'review-card is-rotating-prev'
                    : (animateDirection === 'next' ? 'review-card is-rotating' : 'review-card');

                for (let offset = 0; offset < visibleCount; offset++) {
                    const rev = reviews[(currentIndex + offset) % reviews.length];
                    const rating = Math.min(5, Math.max(1, parseInt(rev.rating, 10) || 5));
                    const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
                    const postedDate = formatReviewDate(rev.created_at);
                    const reviewText = (rev.review || '').trim();
                    const commentHtml = reviewText
                        ? `<p>"${escapeHtml(reviewText)}"</p>`
                        : `<p style="font-style: normal; opacity: 0.75;">Rated ${rating} out of 5 stars</p>`;

                    const card = document.createElement('div');
                    card.className = animClass;
                    card.innerHTML = `
                        <div class="review-card-top">
                            <div class="review-stars" aria-label="${rating} out of 5 stars">${stars} <span>${rating}/5</span></div>
                            <span class="review-date">📅 ${escapeHtml(postedDate)}</span>
                        </div>
                        ${commentHtml}
                        <div class="review-card-footer">
                            <h4>- ${escapeHtml(rev.name || 'Guest Traveler')}</h4>
                        </div>
                    `;
                    gridEl.appendChild(card);
                }

                if (controlsEl) {
                    controlsEl.style.display = reviews.length > 1 ? 'flex' : 'none';
                }
                if (dotsEl && reviews.length > 1) {
                    renderPagination();
                }
            }

            function nextSlide() {
                currentIndex = (currentIndex + 1) % reviews.length;
                renderReviewsWindow('next');
            }

            function prevSlide() {
                currentIndex = (currentIndex - 1 + reviews.length) % reviews.length;
                renderReviewsWindow('prev');
            }

            function startAutoRotate() {
                if (reviews.length <= 1 || autoRotateTimer) return;
                autoRotateTimer = setInterval(nextSlide, 10000);
            }

            function stopAutoRotate() {
                if (autoRotateTimer) {
                    clearInterval(autoRotateTimer);
                    autoRotateTimer = null;
                }
            }

            function restartAutoRotate() {
                stopAutoRotate();
                startAutoRotate();
            }

            if (prevBtn) {
                prevBtn.addEventListener('click', () => {
                    prevSlide();
                    restartAutoRotate();
                });
            }
            if (nextBtn) {
                nextBtn.addEventListener('click', () => {
                    nextSlide();
                    restartAutoRotate();
                });
            }

            wrapperEl.addEventListener('mouseenter', stopAutoRotate);
            wrapperEl.addEventListener('mouseleave', startAutoRotate);
            wrapperEl.addEventListener('focusin', stopAutoRotate);
            wrapperEl.addEventListener('focusout', startAutoRotate);

            let touchStartX = 0;
            gridEl.addEventListener('touchstart', (e) => {
                touchStartX = e.changedTouches[0]?.screenX || 0;
            }, { passive: true });
            gridEl.addEventListener('touchend', (e) => {
                const touchEndX = e.changedTouches[0]?.screenX || 0;
                const diff = touchStartX - touchEndX;
                if (Math.abs(diff) > 40 && reviews.length > 1) {
                    if (diff > 0) nextSlide();
                    else prevSlide();
                    restartAutoRotate();
                }
            }, { passive: true });

            window.addEventListener('resize', () => {
                const nextCount = getVisibleCount(reviews.length);
                if (nextCount !== lastVisibleCount) {
                    renderReviewsWindow('');
                }
            });

            renderReviewsWindow('');
            startAutoRotate();
        } catch (err) {
            console.warn('Reviews sync notice:', err);
        }
    }

    // ================= 5. DYNAMIC GALLERY =================
    async function syncGallery() {
        const galleryGrid = document.querySelector('.gallery-grid');
        if (!galleryGrid) return;
        try {
            const galleryItems = await window.CastleDB.gallery.getAll();
            if (galleryItems && galleryItems.length > 0) {
                galleryGrid.innerHTML = '';
                galleryItems.forEach((item, index) => {
                    const card = document.createElement('div');
                    card.className = `gallery-grid-card filter-item ${item.category || 'nature'}`;
                    card.setAttribute('data-aos', 'fade-up');
                    card.setAttribute('data-aos-delay', (index % 4) * 50);
                    card.innerHTML = `
                        <div class="gallery-grid-image-wrapper">
                            <img src="${item.image_url}" alt="${item.title}" onerror="this.src='/Images/gallery/kerala1.jpg'">
                        </div>
                        <h3>${item.title}</h3>
                    `;
                    galleryGrid.appendChild(card);

                    const img = card.querySelector('img');
                    if (img) {
                        img.style.cursor = 'zoom-in';
                        img.addEventListener('click', () => {
                            const lightbox = document.getElementById('lightbox');
                            if (lightbox) {
                                const lightboxImg = lightbox.querySelector('.lightbox-content');
                                const lightboxCaption = lightbox.querySelector('.lightbox-caption');
                                lightbox.style.display = 'flex';
                                lightboxImg.src = img.src;
                                lightboxCaption.textContent = item.title || img.alt || 'Kerala Visual';
                            }
                        });
                    }
                });
            }
        } catch (err) {
            console.warn('Gallery sync notice:', err);
        }
    }

    // ================= 6. CUSTOMER FEEDBACK MODAL =================
    function initCustomerFeedbackModal() {
        if (!document.querySelector('[data-open-feedback]')) return;

        const ratingLabels = {
            1: 'Poor',
            2: 'Fair',
            3: 'Good',
            4: 'Very Good',
            5: 'Excellent!'
        };

        let modal = document.getElementById('castle-feedback-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'castle-feedback-modal';
            modal.className = 'feedback-modal-overlay';
            modal.style.cssText = 'display: none; position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(5px); z-index: 99999; align-items: center; justify-content: center; padding: 20px;';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-labelledby', 'feedback-modal-title');
            modal.innerHTML = `
                <div class="feedback-modal-card" style="background: #ffffff; color: #0f172a; width: 100%; max-width: 440px; border-radius: 24px; padding: 32px 28px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.3); border-top: 6px solid #047857; position: relative;">
                    <button type="button" class="feedback-modal-close" aria-label="Close feedback modal" style="position: absolute; top: 14px; right: 18px; background: none; border: none; font-size: 28px; line-height: 1; color: #475569; cursor: pointer;">&times;</button>

                    <div id="feedback-form-view">
                        <div class="feedback-modal-header">
                            <h3 id="feedback-modal-title">Rate Your Experience</h3>
                            <p>How was your trip with Castle Travel Hub?</p>
                        </div>

                        <form id="castle-feedback-form" novalidate>
                            <div class="feedback-stars-picker" role="radiogroup" aria-label="Star rating">
                                <button type="button" class="feedback-star-btn" data-rating="1" aria-label="1 star">★</button>
                                <button type="button" class="feedback-star-btn" data-rating="2" aria-label="2 stars">★</button>
                                <button type="button" class="feedback-star-btn" data-rating="3" aria-label="3 stars">★</button>
                                <button type="button" class="feedback-star-btn" data-rating="4" aria-label="4 stars">★</button>
                                <button type="button" class="feedback-star-btn" data-rating="5" aria-label="5 stars">★</button>
                            </div>
                            <div id="feedback-rating-label" class="feedback-rating-label">Tap a star to rate (1–5)</div>

                            <div class="feedback-field">
                                <label for="feedback-name">Your Name <span>(Optional)</span></label>
                                <input type="text" id="feedback-name" placeholder="e.g. Rahul, Kochi" maxlength="80">
                            </div>

                            <div class="feedback-field">
                                <label for="feedback-description">Description <span>(Optional)</span></label>
                                <textarea id="feedback-description" placeholder="Share a few words about your journey..." maxlength="600"></textarea>
                            </div>

                            <div id="feedback-error-msg" class="feedback-error-msg"></div>

                            <button type="submit" id="feedback-submit-btn" class="feedback-submit-btn">Submit Feedback</button>
                        </form>
                    </div>

                    <div id="feedback-success-view" class="feedback-success-view" style="display: none;">
                        <div class="feedback-success-icon">✓</div>
                        <h3 style="margin-bottom: 8px; font-size: 1.45rem;">Thank You!</h3>
                        <p id="feedback-success-text" style="color: #475569; font-size: 0.95rem; margin-bottom: 22px;">
                            Your feedback has been submitted and is awaiting review.
                        </p>
                        <button type="button" id="feedback-done-btn" class="feedback-submit-btn">Done</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        const formView = modal.querySelector('#feedback-form-view');
        const successView = modal.querySelector('#feedback-success-view');
        const successText = modal.querySelector('#feedback-success-text');
        const form = modal.querySelector('#castle-feedback-form');
        const starButtons = modal.querySelectorAll('.feedback-star-btn');
        const ratingLabel = modal.querySelector('#feedback-rating-label');
        const errorMsg = modal.querySelector('#feedback-error-msg');
        const submitBtn = modal.querySelector('#feedback-submit-btn');
        const nameInput = modal.querySelector('#feedback-name');
        const descInput = modal.querySelector('#feedback-description');
        const closeBtn = modal.querySelector('.feedback-modal-close');
        const doneBtn = modal.querySelector('#feedback-done-btn');

        let selectedRating = 0;

        function renderStars(count) {
            starButtons.forEach(btn => {
                const val = parseInt(btn.getAttribute('data-rating'), 10);
                const isActive = val <= count;
                btn.classList.toggle('active', isActive);
                btn.style.color = isActive ? '#eab308' : '#cbd5e1';
            });
            ratingLabel.textContent = count > 0 ? `${count}/5 — ${ratingLabels[count]}` : 'Tap a star to rate (1–5)';
        }

        function resetModal() {
            selectedRating = 0;
            renderStars(0);
            form.reset();
            errorMsg.style.display = 'none';
            errorMsg.textContent = '';
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit Feedback';
            formView.style.display = 'block';
            successView.style.display = 'none';
        }

        function openModal() {
            resetModal();
            modal.classList.add('active');
            modal.style.display = 'flex';
            document.body.style.overflow = 'hidden';
        }

        function closeModal() {
            modal.classList.remove('active');
            modal.style.display = 'none';
            document.body.style.overflow = '';
        }

        starButtons.forEach(btn => {
            const val = parseInt(btn.getAttribute('data-rating'), 10);
            btn.addEventListener('mouseenter', () => renderStars(val));
            btn.addEventListener('mouseleave', () => renderStars(selectedRating));
            btn.addEventListener('click', () => {
                selectedRating = val;
                renderStars(selectedRating);
                errorMsg.style.display = 'none';
            });
        });

        document.addEventListener('click', (e) => {
            if (e.target.closest('[data-open-feedback]')) {
                e.preventDefault();
                openModal();
            }
        });
        closeBtn.addEventListener('click', closeModal);
        doneBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal.classList.contains('active')) closeModal();
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errorMsg.style.display = 'none';

            if (!selectedRating) {
                errorMsg.textContent = 'Please select a star rating from 1 to 5.';
                errorMsg.style.display = 'block';
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting...';

            try {
                const payload = {
                    name: nameInput.value.trim() || 'Guest Traveler',
                    rating: selectedRating,
                    review: descInput.value.trim(),
                    approved: false
                };

                if (window.CastleDB && window.CastleDB.reviews) {
                    await window.CastleDB.reviews.create(payload);
                } else {
                    const existing = JSON.parse(localStorage.getItem('castle_data_reviews') || '[]');
                    existing.unshift({ id: 'rev-' + Date.now(), ...payload, created_at: new Date().toISOString() });
                    localStorage.setItem('castle_data_reviews', JSON.stringify(existing));
                }

                successText.textContent = `Thank you for your ${selectedRating}-star rating! Your feedback has been submitted.`;
                formView.style.display = 'none';
                successView.style.display = 'block';
            } catch (err) {
                console.warn('Feedback submission error:', err);
                errorMsg.textContent = 'Could not submit feedback right now. Please try again.';
                errorMsg.style.display = 'block';
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Feedback';
            }
        });
    }
});
