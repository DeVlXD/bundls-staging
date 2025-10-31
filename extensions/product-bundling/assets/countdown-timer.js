(function() {
    'use strict';
  
    class CountdownTimerEmbed {
      constructor() {
        this.config = window.CountdownTimerConfig;
        this.init();
      }
  
      async init() {
        if (!this.config.enabled) return;
  
        try {
          const timers = await this.fetchActiveTimers();
          if (timers.length > 0) {
            this.renderTimers(timers);
          }
        } catch (error) {
          console.warn('Countdown Timer: Failed to load timers', error);
        }
      }
  
      async fetchActiveTimers() {
        const currentProduct = this.getCurrentProduct();
        const url = `${this.config.apiEndpoint}/active-timers?shop=${this.config.shopDomain}&product=${currentProduct}`;
        
        const response = await fetch(url);
        return response.json();
      }
  
      getCurrentProduct() {
        // Try to get product ID from various sources
        if (window.meta && window.meta.product) {
          return window.meta.product.id;
        }
        
        // Fallback: extract from URL
        const productMatch = window.location.pathname.match(/\/products\/([^\/]+)/);
        return productMatch ? productMatch[1] : null;
      }
  
      renderTimers(timers) {
        timers.forEach(timer => {
          this.renderSingleTimer(timer);
        });
      }
  
      renderSingleTimer(timer) {
        const insertionPoint = this.findInsertionPoint();
        if (!insertionPoint) return;
  
        const timerElement = this.createTimerElement(timer);
        insertionPoint.parentNode.insertBefore(timerElement, insertionPoint);
        this.startCountdown(timerElement, timer);
      }
  
      findInsertionPoint() {
        // Smart detection of where to place timer
        const selectors = [
          'form[action*="/cart/add"]',
          '.product-form',
          '.product__buttons',
          '.product-single__cart',
          '[data-add-to-cart]',
          'button[name="add"]'
        ];
  
        for (const selector of selectors) {
          const element = document.querySelector(selector);
          if (element) return element;
        }
  
        return null;
      }
  
      createTimerElement(timer) {
        const div = document.createElement('div');
        div.className = 'countdown-timer-widget';
        div.setAttribute('data-timer-id', timer.id);
        
        div.innerHTML = this.generateTimerHTML(timer);
        return div;
      }
  
      generateTimerHTML(timer) {
        const design = timer.design;
        let background = design.backgroundColor ? `#${design.backgroundColor}` : '#ffffff';
        
        if (design.cardType === 'gradient') {
          background = `linear-gradient(${design.gradientAngle}deg, #${design.firstGradientColor}, #${design.secondGradientColor})`;
        }
  
        return `
          <div class="countdown-timer" style="
            background: ${background};
            border-radius: ${design.borderRadius}px;
            padding: ${design.insideTopSpacing}px 40px ${design.insideBottomSpacing}px 40px;
            margin: ${design.outsideTopSpacing}px 0 ${design.outsideBottomSpacing}px 0;
            text-align: center;
            ${design.borderSize !== '0' ? `border: ${design.borderSize}px solid #${design.borderColor};` : ''}
          ">
            <h3 style="
              color: #${design.titleColor}; 
              font-size: ${design.titleSize}px;
              margin: 0 0 10px 0;
              font-weight: bold;
            ">
              ${timer.title}
            </h3>
            <p style="
              color: #${design.subheadingColor}; 
              font-size: ${design.subheadingSize}px;
              margin: 0 0 20px 0;
            ">
              ${timer.subheading}
            </p>
            <div class="timer-display" style="
              font-size: ${design.timerSize}px;
              color: #${design.timerColor};
              font-weight: bold;
              letter-spacing: 2px;
              margin-bottom: 10px;
            ">
              <span class="days">00</span>:
              <span class="hours">00</span>:
              <span class="minutes">00</span>:
              <span class="seconds">00</span>
            </div>
            <div class="timer-labels" style="
              font-size: ${design.legendSize}px;
              color: #${design.legendColor};
              display: flex;
              justify-content: center;
              gap: 3.5rem;
              text-transform: uppercase;
              letter-spacing: 1px;
            ">
              <span>${timer.labels.days}</span>
              <span>${timer.labels.hours}</span>
              <span>${timer.labels.minutes}</span>
              <span>${timer.labels.seconds}</span>
            </div>
          </div>
        `;
      }
  
      startCountdown(element, timer) {
        const updateTimer = () => {
          const timeLeft = this.calculateTimeLeft(timer);
          
          element.querySelector('.days').textContent = timeLeft.days;
          element.querySelector('.hours').textContent = timeLeft.hours;
          element.querySelector('.minutes').textContent = timeLeft.minutes;
          element.querySelector('.seconds').textContent = timeLeft.seconds;
        };
  
        updateTimer();
        setInterval(updateTimer, 1000);
      }
  
      calculateTimeLeft(timer) {
        const now = new Date();
        
        if (timer.timerType === 'fixed') {
          const totalSeconds = parseInt(timer.fixedMinutes, 10) * 60;
          const secondsElapsed = Math.floor((now.getTime() % (totalSeconds * 1000)) / 1000);
          const remainingSeconds = totalSeconds - secondsElapsed;
  
          if (remainingSeconds > 0) {
            const days = Math.floor(remainingSeconds / (60 * 60 * 24));
            const hours = Math.floor((remainingSeconds % (60 * 60 * 24)) / (60 * 60));
            const minutes = Math.floor((remainingSeconds % (60 * 60)) / 60);
            const seconds = remainingSeconds % 60;
  
            return {
              days: days.toString().padStart(2, '0'),
              hours: hours.toString().padStart(2, '0'),
              minutes: minutes.toString().padStart(2, '0'),
              seconds: seconds.toString().padStart(2, '0')
            };
          }
        } else {
          const targetDate = new Date(`${timer.endDate}T${timer.hour.padStart(2, '0')}:${timer.minute.padStart(2, '0')}:00`);
          
          if (timer.amPm === 'PM' && parseInt(timer.hour, 10) !== 12) {
            targetDate.setHours(targetDate.getHours() + 12);
          } else if (timer.amPm === 'AM' && parseInt(timer.hour, 10) === 12) {
            targetDate.setHours(0);
          }
  
          const difference = targetDate.getTime() - now.getTime();
  
          if (difference > 0) {
            const days = Math.floor(difference / (1000 * 60 * 60 * 24));
            const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((difference % (1000 * 60)) / 1000);
  
            return {
              days: days.toString().padStart(2, '0'),
              hours: hours.toString().padStart(2, '0'),
              minutes: minutes.toString().padStart(2, '0'),
              seconds: seconds.toString().padStart(2, '0')
            };
          }
        }
  
        return { days: '00', hours: '00', minutes: '00', seconds: '00' };
      }
    }
  
    // Initialize when page loads
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => new CountdownTimerEmbed());
    } else {
      new CountdownTimerEmbed();
    }
  })();