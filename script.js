/* Terraria Biomes - Project 2 interactions, written with jQuery.
   Event types used: submit, click, change, focus/blur, keyup, keypress, input, mousemove, mouseleave. */
$(function () {

    /* ---------- Storage: there is no server, so accounts and the wallet live in localStorage ---------- */
    function getUsers() { return JSON.parse(localStorage.getItem('tb_users') || '{}'); }
    function saveUsers(users) { localStorage.setItem('tb_users', JSON.stringify(users)); }
    function findByEmail(email) {
        var users = getUsers();
        email = $.trim(email).toLowerCase();
        for (var key in users) {
            if (users[key].email === email) return key;
        }
        return null;
    }
    function currentUser() { return localStorage.getItem('tb_session') || sessionStorage.getItem('tb_session'); }

    /* ---------- Coins: 100 copper = 1 silver, 100 silver = 1 gold, 100 gold = 1 platinum ---------- */
    function formatCoins(copper) {
        var parts = [];
        var units = [['platinum', 1000000], ['gold', 10000], ['silver', 100], ['copper', 1]];
        $.each(units, function (_, unit) {
            var n = Math.floor(copper / unit[1]);
            copper %= unit[1];
            if (n) parts.push(n + ' ' + unit[0]);
        });
        return parts.join(' ') || '0 copper';
    }
    console.assert(formatCoins(10250) === '1 gold 2 silver 50 copper', 'formatCoins mixed');
    console.assert(formatCoins(0) === '0 copper', 'formatCoins zero');

    /* ---------- Validation rules: each returns an error message, or '' when the value is fine ---------- */
    var rules = {
        required: function (v) { return $.trim(v) ? '' : 'This field is required.'; },
        name: function (v) {
            return /^[A-Za-z][\w .'-]{1,39}$/.test($.trim(v)) ? '' : 'Enter your name: 2-40 characters, starting with a letter.';
        },
        username: function (v) {
            return /^[A-Za-z0-9_]{3,16}$/.test(v) ? '' : '3-16 characters: letters, numbers or _.';
        },
        newUsername: function (v) {
            return rules.username(v) || (getUsers()[v.toLowerCase()] ? 'That username is already taken.' : '');
        },
        email: function (v) {
            return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($.trim(v)) ? '' : 'Enter a valid email, e.g. guide@terraria.com.';
        },
        newEmail: function (v) {
            return rules.email(v) || (findByEmail(v) ? 'An account already uses this email.' : '');
        },
        knownEmail: function (v) {
            return rules.email(v) || (findByEmail(v) ? '' : 'No account uses this email.');
        },
        password: function (v) {
            return v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v) ? '' : 'At least 8 characters, with a letter and a number.';
        },
        confirm: function (v, $form) {
            return v && v === $form.find('[data-rule=password]').val() ? '' : 'Passwords do not match.';
        },
        choice: function (v, $form, $el) {
            return $form.find('[name="' + $el.attr('name') + '"]:checked').length ? '' : 'Please pick one option.';
        },
        message: function (v) {
            var n = $.trim(v).length;
            return n >= 20 ? '' : 'Please write at least 20 characters (' + n + ' so far).';
        },
        quantity: function (v, $form, $el) {
            var n = Number(v), max = Number($el.attr('max'));
            return Number.isInteger(n) && n >= 1 && n <= max ? '' : 'Choose an amount from 1 to ' + max + '.';
        },
        agree: function (v, $form, $el) { return $el.is(':checked') ? '' : 'You must accept this to continue.'; }
    };

    function validateField($el) {
        var $field = $el.closest('.field');
        var msg = rules[$el.data('rule')]($el.val() || '', $el.closest('form'), $el);
        $field.addClass('touched').toggleClass('invalid', !!msg).toggleClass('valid', !msg);
        $field.find('.error').text(msg);
        return !msg;
    }

    function validateForm($form) {
        var ok = true;
        $form.find('[data-rule]').each(function () {
            if ($(this).closest('[hidden]').length) return; // skip fields the user cannot see
            if (!validateField($(this))) ok = false;
        });
        if (!ok) $form.find('.invalid').first().find('input, select, textarea').first().trigger('focus');
        return ok;
    }

    function showResult($form, text, isError) {
        $form.find('.form-result').removeClass('ok fail').addClass(isError ? 'fail' : 'ok')
            .text(text).hide().fadeIn(200);
    }

    function resetForm($form) {
        $form[0].reset();
        $form.find('.field').removeClass('valid invalid touched').find('.error').text('');
    }

    /* ---------- Shared field events ---------- */

    // FOCUS: show the hint of the field being filled in. BLUR: check the field when the user leaves it.
    $('.wiki-form')
        .on('focus', 'input, select, textarea', function () {
            $(this).closest('.field').addClass('active').find('.hint').stop(true, true).slideDown(150);
        })
        .on('blur', 'input, select, textarea', function () {
            var $field = $(this).closest('.field');
            $field.removeClass('active').find('.hint').stop(true, true).slideUp(150);
            var $ruled = $field.find('[data-rule]');
            if ($ruled.length && !$(this).is(':radio, :checkbox')) validateField($ruled);
        })
        // KEYUP: once a field has been checked, re-check it while typing so the error clears right away
        .on('keyup', '[data-rule]', function () {
            if ($(this).closest('.field').hasClass('touched')) validateField($(this));
            var $confirm = $(this).closest('form').find('[data-rule=confirm]');
            if ($(this).is('[data-rule=password]') && $confirm.closest('.field').hasClass('touched')) validateField($confirm);
        })
        // CHANGE: selects, radios and checkboxes are validated as soon as they change
        .on('change', 'select, :radio, :checkbox', function () {
            var $ruled = $(this).closest('.field').find('[data-rule]');
            if ($ruled.length) validateField($ruled);
        });

    // MOUSEDOWN: keep focus in the field while the button is pressed, otherwise the blur check
    // shows an error, the button moves down, and the click is lost
    $('.wiki-form [type=submit]').on('mousedown', function (e) { e.preventDefault(); });

    // KEYPRESS: block characters that can never be valid in this field (e.g. spaces in a username)
    $('[data-allow]').on('keypress', function (e) {
        if (e.which < 32 || e.ctrlKey || e.metaKey) return; // let Enter, Backspace and shortcuts through
        var key = String.fromCharCode(e.which);
        if (!new RegExp($(this).data('allow')).test(key)) {
            e.preventDefault();
            $(this).closest('.field').addClass('invalid').find('.error').text('"' + key + '" is not allowed here.');
        }
    });

    // CLICK: show or hide a password
    $('.toggle-pw').on('click', function () {
        var $input = $(this).siblings('input');
        var show = $input.attr('type') === 'password';
        $input.attr('type', show ? 'text' : 'password');
        $(this).text(show ? 'Hide' : 'Show').attr('aria-pressed', show);
    });

    // KEYUP: warn when Caps Lock is on while typing a password
    $('input[type=password]').on('keyup', function (e) {
        var native = e.originalEvent;
        var capsOn = !!(native && native.getModifierState && native.getModifierState('CapsLock'));
        $(this).closest('.field').find('.caps').prop('hidden', !capsOn);
    });

    /* ---------- Navigation: login status on every page ---------- */
    var $status = $('#user-status');
    if (currentUser()) {
        $status.html('Logged in as <strong></strong> <a href="#" id="logout">Log out</a>');
        $status.find('strong').text(currentUser());
    } else {
        $status.html('<a href="login.html">Login</a> <a href="register.html">Register</a>');
    }
    // CLICK: log out
    $status.on('click', '#logout', function (e) {
        e.preventDefault();
        localStorage.removeItem('tb_session');
        sessionStorage.removeItem('tb_session');
        location.reload();
    });

    /* ---------- Main page: biome search and cursor tooltip ---------- */
    function filterBiomes() {
        var query = $.trim($('#biome-search').val()).toLowerCase();
        var shown = 0;
        $('.biome-card').each(function () {
            var match = $(this).text().toLowerCase().indexOf(query) !== -1;
            $(this).parent().prop('hidden', !match);
            if (match) shown++;
        });
        $('#no-biomes').prop('hidden', shown > 0);
    }
    $('#biome-form').on('submit', function (e) { e.preventDefault(); filterBiomes(); });
    // KEYUP: filter the list while the user types
    $('#biome-search').on('keyup search', filterBiomes);

    // MOUSEMOVE: a short description follows the cursor over each biome card
    var $tip = $('<div class="cursor-tip" role="tooltip" hidden></div>').appendTo('body');
    $('.biome-card')
        .on('mousemove', function (e) {
            $tip.text($(this).data('desc')).prop('hidden', false).css({ left: e.pageX + 16, top: e.pageY + 18 });
        })
        .on('mouseleave', function () { $tip.prop('hidden', true); });

    /* ---------- Form 1: Register ---------- */
    // KEYUP: password strength meter
    $('#reg-password').on('keyup', function () {
        var v = $(this).val();
        var score = [v.length >= 8, /[a-z]/.test(v) && /[A-Z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v), v.length >= 12]
            .filter(Boolean).length;
        var labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong'];
        $('#strength-bar').css('width', (score * 20) + '%').attr('data-score', score);
        $('#strength-text').text(v ? labels[score] : '');
    });

    // CHANGE: preview the favourite biome the user picked
    $('#reg-biome').on('change', function () {
        var img = $(this).find(':selected').data('img');
        $('#biome-preview').attr('src', img).prop('hidden', !img);
    });

    $('#register-form').on('submit', function (e) {
        e.preventDefault();
        var $form = $(this);
        if (!validateForm($form)) { showResult($form, 'Please fix the highlighted fields.', true); return; }
        var name = $('#reg-username').val();
        var users = getUsers();
        users[name.toLowerCase()] = {
            name: name,
            email: $.trim($('#reg-email').val()).toLowerCase(),
            password: $('#reg-password').val(), // shortcut: plain text in localStorage, fine for a class demo only
            biome: $('#reg-biome').val()
        };
        saveUsers(users);
        $form.find('[type=submit]').prop('disabled', true);
        showResult($form, 'Welcome, ' + name + '! Your account was created. Taking you to the login page...');
        setTimeout(function () { location.href = 'login.html'; }, 1800);
    });

    /* ---------- Form 2: Login ---------- */
    $('#login-form').on('submit', function (e) {
        e.preventDefault();
        var $form = $(this);
        if (!validateForm($form)) { showResult($form, 'Please fill in both fields.', true); return; }
        var id = $.trim($('#login-id').val()).toLowerCase();
        var users = getUsers();
        var key = users[id] ? id : findByEmail(id);
        if (!key || users[key].password !== $('#login-password').val()) {
            showResult($form, 'Wrong username/email or password.', true);
            $('#login-password').val('').trigger('focus');
            return;
        }
        var store = $('#login-remember').is(':checked') ? localStorage : sessionStorage;
        store.setItem('tb_session', users[key].name);
        $form.find('[type=submit]').prop('disabled', true);
        showResult($form, 'Welcome back, ' + users[key].name + '! Taking you to the biomes...');
        setTimeout(function () { location.href = 'main.html'; }, 1500);
    });

    /* ---------- Form 3: Forgot password ---------- */
    $('#forgot-form').on('submit', function (e) {
        e.preventDefault();
        var $form = $(this);
        if (!validateForm($form)) { showResult($form, 'Please fix the highlighted fields.', true); return; }
        var users = getUsers();
        var key = findByEmail($('#forgot-email').val());
        users[key].password = $('#forgot-password').val();
        saveUsers(users);
        $form.find('[type=submit]').prop('disabled', true);
        showResult($form, 'Password updated for ' + users[key].name + '. Taking you to the login page...');
        setTimeout(function () { location.href = 'login.html'; }, 1800);
    });

    /* ---------- Form 4: Contact / feedback ---------- */
    // CHANGE: only ask which page is wrong when the user is reporting wrong information
    $('#topic').on('change', function () {
        $('#page-field').prop('hidden', $(this).val() !== 'report');
    });

    // INPUT: live character counter for the message
    $('#message').on('input', function () {
        var max = Number($(this).attr('maxlength'));
        var n = $(this).val().length;
        $('#message-count').text(n + ' / ' + max).toggleClass('near-limit', n > max * 0.9);
    });

    if (currentUser()) $('#contact-name').val(currentUser());

    $('#contact-form').on('submit', function (e) {
        e.preventDefault();
        var $form = $(this);
        if (!validateForm($form)) { showResult($form, 'Please fix the highlighted fields.', true); return; }
        var name = $.trim($('#contact-name').val());
        var topic = $('#topic option:selected').text();
        var rating = $('#rating').val();
        resetForm($form);
        $('#page-field').prop('hidden', true);
        $('#message-count').text('0 / ' + $('#message').attr('maxlength'));
        showResult($form, 'Thanks, ' + name + '! We got your "' + topic + '" message and your ' + rating + '/5 rating.');
    });

    /* ---------- Form 5: Item shop ---------- */
    var START_WALLET = 50000; // 5 gold
    function getWallet() {
        var w = localStorage.getItem('tb_wallet');
        return w === null ? START_WALLET : Number(w);
    }
    function orderTotal() {
        var price = Number($('#item').find(':selected').data('price')) || 0;
        var qty = parseInt($('#quantity').val(), 10) || 0;
        return price * qty;
    }
    function updateShop() {
        $('#wallet').text(formatCoins(getWallet()));
        $('#unit-price').text(formatCoins(Number($('#item').find(':selected').data('price')) || 0));
        $('#total').text(formatCoins(orderTotal())).toggleClass('too-much', orderTotal() > getWallet());
    }

    if ($('#shop-form').length) {
        if (currentUser()) $('#buyer').val(currentUser());
        updateShop();
    }

    // CHANGE + KEYUP: recalculate the total when the item or amount changes
    $('#item, #quantity').on('change keyup', updateShop);

    // CLICK: +/- buttons for the amount
    $('.qty-btn').on('click', function () {
        var $qty = $('#quantity');
        var n = (parseInt($qty.val(), 10) || 0) + Number($(this).data('step'));
        $qty.val(Math.min(Math.max(n, 1), Number($qty.attr('max'))));
        validateField($qty);
        updateShop();
    });

    // CLICK: refill the wallet so the shop can be tried again
    $('#refill').on('click', function () {
        localStorage.setItem('tb_wallet', START_WALLET);
        updateShop();
    });

    $('#shop-form').on('submit', function (e) {
        e.preventDefault();
        var $form = $(this);
        if (!validateForm($form)) { showResult($form, 'Please fix the highlighted fields.', true); return; }
        var total = orderTotal();
        if (total > getWallet()) {
            showResult($form, 'Not enough coins: this costs ' + formatCoins(total) + ' but you have ' + formatCoins(getWallet()) + '.', true);
            return;
        }
        localStorage.setItem('tb_wallet', getWallet() - total);
        var summary = $('#quantity').val() + ' x ' + $('#item option:selected').data('name') +
            ' for ' + formatCoins(total) + ', delivered to the ' + $('[name=delivery]:checked').val() + '.';
        var buyer = $.trim($('#buyer').val());
        resetForm($form);
        $('#buyer').val(buyer);
        updateShop();
        showResult($form, 'Order placed: ' + summary);
    });
});
