export default class PicklistBackorder {
    constructor($scope, context) {
        this.$scope = $scope;
        this.context = context;
        this.$list = $('[data-picklist-backorder-list]', $scope);
        this.lastData = null;
    }

    render(data, mainQty) {
        if (!this.$list.length) return;
        this.lastData = data;

        const selections = Array.isArray(data && data.selected_picklist_options)
            ? data.selected_picklist_options
            : [];
        const details = Array.isArray(data && data.picklist_products_details)
            ? data.picklist_products_details
            : [];

        const detailsByProductId = new Map(
            details
                .filter(d => d && typeof d.product_id === 'number')
                .map(d => [d.product_id, d]),
        );

        const lines = this.buildLines(selections, detailsByProductId, mainQty);
        this.paint(lines);
    }

    rerender(mainQty) {
        if (this.lastData) this.render(this.lastData, mainQty);
    }

    buildLines(selections, detailsByProductId, mainQty) {
        const groups = new Map();

        selections.forEach(sel => {
            if (!sel || sel.auto_adjust_inventory_flag !== true) return;
            if (typeof sel.product_id !== 'number') return;

            const existing = groups.get(sel.product_id);
            if (existing) {
                existing.count += 1;
                existing.attributeValueIds.push(sel.attribute_value_id);
            } else {
                groups.set(sel.product_id, {
                    productId: sel.product_id,
                    count: 1,
                    attributeValueIds: [sel.attribute_value_id],
                });
            }
        });

        const lines = [];
        const requestedQty = parseInt(mainQty, 10) || 0;

        groups.forEach(({ productId, count, attributeValueIds }) => {
            const detail = detailsByProductId.get(productId);
            if (!detail) return;
            if (detail.is_stock_tracked === false) return;
            if (detail.purchasable === false) return;

            const unlimited = detail.unlimited_backorder === true;
            const onHand = parseInt(detail.available_on_hand, 10) || 0;
            const availableForBackorder = parseInt(detail.available_for_backorder, 10) || 0;

            const totalRequested = requestedQty * count;
            const backordered = unlimited
                ? Math.max(0, totalRequested - onHand)
                : Math.max(0, Math.min(totalRequested - onHand, availableForBackorder));

            if (backordered <= 0) return;

            const name = this.findOptionLabel(attributeValueIds);
            if (!name) return;

            lines.push({ productId, name, qty: backordered });
        });

        return lines;
    }

    findOptionLabel(attributeValueIds) {
        for (const id of attributeValueIds) {
            if (id !== undefined && id !== null) {
                const $label = $(`label[data-product-attribute-value="${id}"]`, this.$scope);
                const text = $label.length ? $label.text().trim() : '';
                if (text) return text;
            }
        }
        return '';
    }

    paint(lines) {
        this.$list.empty();

        if (!lines.length) {
            this.$list.hide();
            return;
        }

        const promptText = this.context.backorderAvailabilityPrompt;
        const qtyTemplate = this.context.quantityBackorderedMessage
            || '__QTY__ will be backordered';

        lines.forEach(({ name, qty }) => {
            const qtyMsg = qtyTemplate.replace('__QTY__', qty);
            const suffix = promptText ? ` (${promptText})` : '';
            const $li = $('<li>', {
                class: 'productView-picklist-backorder-item',
            }).text(`${name}: ${qtyMsg}${suffix}`);
            this.$list.append($li);
        });

        this.$list.show();
    }
}
