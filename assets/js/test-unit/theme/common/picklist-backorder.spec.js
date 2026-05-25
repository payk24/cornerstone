import PicklistBackorder from '../../../theme/common/picklist-backorder';

const detail = (overrides = {}) => ({
    product_id: 80,
    available_for_backorder: 10,
    unlimited_backorder: false,
    available_on_hand: 0,
    available_to_sell: 10,
    backorder_message_id: 0,
    purchasable: true,
    is_stock_tracked: true,
    ...overrides,
});

const selection = (overrides = {}) => ({
    product_attribute_id: 113,
    attribute_value_id: 98,
    product_id: 80,
    auto_adjust_inventory_flag: true,
    ...overrides,
});

const buildScope = (optionLabels = {}) => {
    const labelMarkup = Object.entries(optionLabels)
        .map(([id, label]) => `<label data-product-attribute-value="${id}" class="form-label">${label}</label>`)
        .join('');
    const $scope = $(
        `<div>
            <div data-product-option-change>${labelMarkup}</div>
            <div class="form-field form-field--stock">
                <p data-product-backordered></p>
                <ul class="productView-picklist-backorder" data-picklist-backorder-list style="display:none;"></ul>
            </div>
        </div>`,
    );
    $scope.appendTo(document.body);
    return $scope;
};

describe('PicklistBackorder', () => {
    let $scope;

    afterEach(() => {
        if ($scope) {
            $scope.remove();
            $scope = null;
        }
    });

    describe('render()', () => {
        let context;

        beforeEach(() => {
            context = {
                backorderAvailabilityPrompt: 'Pre-order; ships in 2-4 weeks',
                quantityBackorderedMessage: '__QTY__ will be backordered',
            };
        });

        it('no-ops when the list container is not present in scope', () => {
            $scope = $('<div></div>').appendTo(document.body);
            const renderer = new PicklistBackorder($scope, context);

            expect(() => renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail()],
            }, 5)).not.toThrow();
        });

        it('hides the list and renders no items when payload arrays are empty', () => {
            $scope = buildScope();
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({ selected_picklist_options: [], picklist_products_details: [] }, 5);

            const $list = $('[data-picklist-backorder-list]', $scope);
            expect($list.children('li').length).toBe(0);
            expect($list.css('display')).toBe('none');
        });

        it('tolerates missing payload keys', () => {
            $scope = buildScope();
            const renderer = new PicklistBackorder($scope, context);

            expect(() => renderer.render({}, 5)).not.toThrow();
            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
        });

        it('renders one line with name, qty, and store-level prompt for a backorderable selection', () => {
            $scope = buildScope({ 98: 'FROGTAPE Multi-Surface Labelling Tape' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail({ available_on_hand: 1, available_for_backorder: 10 })],
            }, 5);

            const $items = $('[data-picklist-backorder-list] li', $scope);
            expect($items.length).toBe(1);
            const text = $items.eq(0).text();
            expect(text).toContain('FROGTAPE Multi-Surface Labelling Tape');
            expect(text).toContain('4 will be backordered');
            expect(text).toContain('(Pre-order; ships in 2-4 weeks)');
        });

        it('skips selections with auto_adjust_inventory_flag set to false', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection({ auto_adjust_inventory_flag: false })],
                picklist_products_details: [detail()],
            }, 5);

            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
        });

        it('skips selections whose linked product is not stock-tracked (caveat 8 residue case)', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail({
                    is_stock_tracked: false,
                    available_on_hand: 5,
                    available_for_backorder: 10,
                    available_to_sell: 15,
                })],
            }, 5);

            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
        });

        it('renders mainQty without clamping when unlimited_backorder is true', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail({
                    unlimited_backorder: true,
                    available_for_backorder: null,
                    available_on_hand: 0,
                    available_to_sell: 0,
                })],
            }, 7);

            const $items = $('[data-picklist-backorder-list] li', $scope);
            expect($items.length).toBe(1);
            expect($items.eq(0).text()).toContain('7 will be backordered');
        });

        it('silently skips a selection whose product has no matching details entry', () => {
            $scope = buildScope({ 98: 'FROGTAPE', 99: 'BARKEEPERS' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [
                    selection({ product_id: 80, attribute_value_id: 98 }),
                    selection({ product_attribute_id: 114, product_id: 81, attribute_value_id: 99 }),
                ],
                picklist_products_details: [detail({ product_id: 80 })],
            }, 5);

            const $items = $('[data-picklist-backorder-list] li', $scope);
            expect($items.length).toBe(1);
            expect($items.eq(0).text()).toContain('FROGTAPE');
        });

        it('dedups two selections pointing at the same linked product and multiplies qty by selection count', () => {
            $scope = buildScope({ 98: 'FROGTAPE A', 99: 'FROGTAPE B' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [
                    selection({ product_id: 80, attribute_value_id: 98, product_attribute_id: 113 }),
                    selection({ product_id: 80, attribute_value_id: 99, product_attribute_id: 114 }),
                ],
                picklist_products_details: [detail({
                    product_id: 80,
                    available_on_hand: 2,
                    available_for_backorder: 20,
                    available_to_sell: 22,
                })],
            }, 3);

            // mainQty=3 * count=2 - onHand=2 = 4 backordered (under AFB=20, so no clamp)
            const $items = $('[data-picklist-backorder-list] li', $scope);
            expect($items.length).toBe(1);
            expect($items.eq(0).text()).toContain('4 will be backordered');
        });

        it('clamps the backordered qty to available_for_backorder', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail({
                    available_on_hand: 0,
                    available_for_backorder: 3,
                    available_to_sell: 3,
                })],
            }, 10);

            const $items = $('[data-picklist-backorder-list] li', $scope);
            expect($items.length).toBe(1);
            expect($items.eq(0).text()).toContain('3 will be backordered');
        });

        it('does not render a line when on-hand stock covers the requested qty', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail({
                    available_on_hand: 20,
                    available_for_backorder: 10,
                    available_to_sell: 30,
                })],
            }, 5);

            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
        });

        it('full-sweep clears prior rendered lines on a subsequent render with empty arrays', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail()],
            }, 5);
            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(1);

            renderer.render({ selected_picklist_options: [], picklist_products_details: [] }, 5);
            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
            expect($('[data-picklist-backorder-list]', $scope).css('display')).toBe('none');
        });

        it('omits the parenthesized prompt suffix when backorderAvailabilityPrompt is empty', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder(
                $scope,
                { backorderAvailabilityPrompt: '', quantityBackorderedMessage: '__QTY__ will be backordered' },
            );

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail()],
            }, 5);

            const $items = $('[data-picklist-backorder-list] li', $scope);
            expect($items.length).toBe(1);
            expect($items.eq(0).text()).not.toContain('(');
        });

        it('rerender(qty) re-applies cached data with the new qty', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail()],
            }, 1);
            expect($('[data-picklist-backorder-list] li', $scope).eq(0).text()).toContain('1 will be backordered');

            renderer.rerender(5);
            expect($('[data-picklist-backorder-list] li', $scope).eq(0).text()).toContain('5 will be backordered');
        });

        it('rerender(qty) no-ops when no prior render has captured data', () => {
            $scope = buildScope();
            const renderer = new PicklistBackorder($scope, context);
            expect(() => renderer.rerender(5)).not.toThrow();
            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
        });

        it('skips a selection when the linked product is not purchasable', () => {
            $scope = buildScope({ 98: 'FROGTAPE' });
            const renderer = new PicklistBackorder($scope, context);

            renderer.render({
                selected_picklist_options: [selection()],
                picklist_products_details: [detail({ purchasable: false })],
            }, 5);

            expect($('[data-picklist-backorder-list] li', $scope).length).toBe(0);
        });
    });
});
